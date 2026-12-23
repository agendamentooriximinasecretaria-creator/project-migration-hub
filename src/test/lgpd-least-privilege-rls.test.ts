import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const casesPage = readFileSync(resolve(process.cwd(), 'src/cad/features/cases/CasesPage.tsx'), 'utf8');
const caseFormPage = readFileSync(resolve(process.cwd(), 'src/cad/features/cases/CaseFormPage.tsx'), 'utf8');
const citizensPage = readFileSync(resolve(process.cwd(), 'src/cad/features/citizens/CitizensPage.tsx'), 'utf8');

const migrationSql = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/20261223030405_cadvisita_phase3_lgpd_least_privilege.sql'),
  'utf8',
);

function policy(name: string): string {
  const match = migrationSql.match(new RegExp('CREATE POLICY\\s+' + name + '\\b[\\s\\S]*?;', 'i'));
  if (!match) throw new Error('Policy ' + name + ' not found in Phase 3 migration.');
  return match[0];
}

function functionDefinition(name: string): string {
  const match = migrationSql.match(new RegExp(
    'CREATE OR REPLACE FUNCTION public\\.' + name + '\\b[\\s\\S]*?\\$function\\$;',
    'i',
  ));
  if (!match) throw new Error('Function ' + name + ' not found in Phase 3 migration.');
  return match[0];
}

describe('Fase 3 — contratos RLS de menor privilégio', () => {
  it('resolve somente o vínculo ativo do entrevistador na organização da sessão', () => {
    const helper = functionDefinition('fn_my_team_member_id');
    expect(helper).toMatch(/profile_id\s*=\s*\(SELECT auth\.uid\(\)\)/i);
    expect(helper).toMatch(/organization_id\s*=\s*\(SELECT public\.fn_current_org\(\)\)/i);
    expect(helper).toMatch(/active\s*=\s*true/i);
    expect(helper).toMatch(/ORDER BY tm\.id\s+LIMIT 1/i);
  });

  it('usa helpers booleanos escopados para impedir recursão entre RLS de cidadãos e casos', () => {
    for (const name of ['fn_citizen_has_my_assigned_case', 'fn_citizen_has_my_assigned_visit']) {
      const helper = functionDefinition(name);
      expect(helper).toMatch(/SECURITY DEFINER/i);
      expect(helper).toMatch(/auth\.uid\(\) IS NOT NULL/i);
      expect(helper).toMatch(/fn_has_role\(ARRAY\['entrevistador'\]/i);
      expect(helper).toMatch(/fn_current_org\(\)/i);
    }
    expect(functionDefinition('fn_citizen_has_my_assigned_case'))
      .toMatch(/sc\.assigned_to\s*=\s*\(SELECT public\.fn_my_team_member_id\(\)\)/i);
    expect(functionDefinition('fn_citizen_has_my_assigned_visit'))
      .toMatch(/v\.interviewer_id\s*=\s*\(SELECT public\.fn_my_team_member_id\(\)\)/i);
  });

  it('restringe cidadãos ao município, respeita exclusão e limita entrevistadores aos seus vínculos', () => {
    const select = policy('citizens_select');
    expect(select).toMatch(/organization_id\s*=\s*\(SELECT public\.fn_current_org\(\)\)/i);
    expect(select).toMatch(/deleted_at IS NULL[\s\S]*fn_can_manage/i);
    expect(select).toMatch(/fn_can_manage/);
    expect(select).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
    expect(select).toMatch(/fn_can_audit/);
    expect(select).toMatch(/fn_citizen_has_my_assigned_case/);
    expect(select).toMatch(/fn_citizen_has_my_assigned_visit/);
  });

  it('permite inserir cidadãos apenas à gestão e recepção', () => {
    const insert = policy('citizens_insert');
    expect(insert).toMatch(/FOR INSERT TO authenticated/i);
    expect(insert).toMatch(/fn_can_write/);
    expect(insert).toMatch(/fn_can_manage/);
    expect(insert).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
    expect(insert).not.toMatch(/entrevistador/i);
  });

  it('limita UPDATE de cidadãos com USING e WITH CHECK e protege campos de exclusão', () => {
    const update = policy('citizens_update');
    expect(update).toMatch(/USING\s*\(/i);
    expect(update).toMatch(/WITH CHECK\s*\(/i);
    expect(update).toMatch(/fn_citizen_has_my_assigned_case/);
    expect(update).toMatch(/fn_citizen_has_my_assigned_visit/);
    expect(update).toMatch(/deleted_by IS NULL/i);
    expect(update).toMatch(/deleted_reason IS NULL/i);
  });

  it('faz endereços herdarem a leitura do cidadão e permite escrita do entrevistador somente com caso atribuído', () => {
    const select = policy('citizen_addresses_select');
    expect(select).toMatch(/FROM public\.citizens c/i);
    expect(select).toMatch(/c\.id = citizen_addresses\.citizen_id/i);

    for (const name of ['citizen_addresses_insert', 'citizen_addresses_update']) {
      const write = policy(name);
      expect(write).toMatch(/fn_can_manage/);
      expect(write).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
      expect(write).toMatch(/fn_citizen_has_my_assigned_case/);
      expect(write).not.toMatch(/fn_citizen_has_my_assigned_visit/);
    }
    expect(policy('citizen_addresses_update')).toMatch(/USING[\s\S]*WITH CHECK/i);
  });

  it('isola a leitura de atendimentos e bloqueia INSERT avulso por entrevistadores', () => {
    const select = policy('service_cases_select');
    expect(select).toMatch(/fn_can_manage/);
    expect(select).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
    expect(select).toMatch(/fn_can_audit/);
    expect(select).toMatch(/assigned_to\s*=\s*\(SELECT public\.fn_my_team_member_id\(\)\)/i);

    const insert = policy('service_cases_insert');
    expect(insert).toMatch(/fn_can_manage/);
    expect(insert).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
    expect(insert).not.toMatch(/entrevistador/i);
  });

  it('escopa agendamentos e visitas às atribuições individuais do entrevistador', () => {
    expect(policy('appointments_select'))
      .toMatch(/assigned_to\s*=\s*\(SELECT public\.fn_my_team_member_id\(\)\)/i);
    expect(policy('visits_select'))
      .toMatch(/interviewer_id\s*=\s*\(SELECT public\.fn_my_team_member_id\(\)\)/i);
    for (const name of ['appointments_select', 'visits_select']) {
      expect(policy(name)).toMatch(/fn_can_manage/);
      expect(policy(name)).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
      expect(policy(name)).toMatch(/fn_can_audit/);
    }
  });

  it('revoga execução pública/anon dos helpers de segurança', () => {
    for (const signature of [
      'public.fn_my_team_member_id()',
      'public.fn_citizen_has_my_assigned_case(uuid)',
      'public.fn_citizen_has_my_assigned_visit(uuid)',
    ]) {
      expect(migrationSql).toContain('REVOKE ALL ON FUNCTION ' + signature + ' FROM PUBLIC, anon');
      expect(migrationSql).toContain('GRANT EXECUTE ON FUNCTION ' + signature + ' TO authenticated');
    }
  });

  it('fecha o bypass SECURITY DEFINER na RPC transacional de criação de casos', () => {
    const rpc = functionDefinition('fn_create_service_case_bundle');
    expect(rpc).toMatch(/SECURITY DEFINER/i);
    expect(rpc).toMatch(/fn_can_manage/);
    expect(rpc).toMatch(/fn_has_role\(ARRAY\['recepcao'/i);
    expect(rpc).toMatch(/Somente a gestão ou a recepção pode criar atendimentos/i);
    expect(rpc.indexOf('Somente a gestão ou a recepção pode criar atendimentos'))
      .toBeLessThan(rpc.indexOf('INSERT INTO public.service_cases'));
    expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.fn_create_service_case_bundle[\s\S]*FROM PUBLIC, anon/i);
    expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.fn_create_service_case_bundle[\s\S]*TO authenticated/i);
  });


  it('remove a criação pela interface para entrevistadores sem retirar edição de itens atribuídos', () => {
    expect(casesPage).toContain("canWrite && (canManage || role === 'recepcao') ?");
    expect(citizensPage).toContain("canWrite && (canManage || role === 'recepcao') ?");
    expect(citizensPage).toContain('canWrite ? <Button variant="ghost" size="sm" onClick={() => setCidadaoParaEditar(c)}');
    expect(caseFormPage).toContain("const podeCriarCaso = canManage || role === 'recepcao';");
    expect(caseFormPage).toContain('if (!editando && !podeCriarCaso)');
    expect(caseFormPage).toContain('enabled: !editando && !modoDemo && podeCriarCaso');
  });

  it('não adiciona tabelas, colunas ou índices nesta etapa', () => {
    expect(migrationSql).not.toMatch(/CREATE\s+TABLE|ALTER\s+TABLE|ADD\s+COLUMN|CREATE\s+(UNIQUE\s+)?INDEX/i);
  });
});
