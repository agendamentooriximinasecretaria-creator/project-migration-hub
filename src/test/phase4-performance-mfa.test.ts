import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8');
}

const agenda = source('src/cad/features/agenda/AgendaPage.tsx');
const team = source('src/cad/features/team/TeamPage.tsx');
const api = source('src/cad/features/api.ts');
const mfaGate = source('src/cad/features/auth/MasterMfaGate.tsx');
const migration = source('supabase/migrations/20261223031500_cadvisita_phase4_team_operational_summary_and_master_mfa.sql');
const phase3Migration = source('supabase/migrations/20261223030405_cadvisita_phase3_lgpd_least_privilege.sql');

function functionBody(file: string, signature: string): string {
  const start = file.indexOf(signature);
  if (start < 0) throw new Error('Function signature not found: ' + signature);
  const next = file.indexOf('\nexport ', start + signature.length);
  return file.slice(start, next < 0 ? file.length : next);
}

describe('Fase 4 — performance da Agenda e Equipe', () => {
  it('não baixa mais 5.000 casos ao abrir a Agenda', () => {
    expect(agenda).not.toMatch(/page_size\s*:\s*5000/i);
    expect(agenda).toContain('page_size: 40');
    expect(agenda).toContain('appointment_date_before: form.scheduled_date || data');
    expect(agenda).toContain("visit_statuses: ['agendado', 'pendente', 'reagendado', 'nao_realizado']");
    expect(agenda).toContain("novoAberto && modoModalAgenda === 'selecionar'");
    expect(agenda).toContain('search: buscaCasoAplicada');
  });

  it('filtra no Postgres por situação, data e busca antes de paginar a Agenda', () => {
    const listCases = functionBody(api, 'export async function listCases(');
    expect(listCases).toContain("consulta.in('visit_status', filters.visit_statuses)");
    expect(listCases).toContain('appointment_date.lte.');
    expect(listCases).toContain('appointment_date.is.null');
    expect(listCases).toContain('and(');
    expect(listCases).toContain('.range(offset, inicio + pageSize - 1)');
  });

  it('não baixa mais 5.000 casos nem visitas brutas para a Equipe', () => {
    expect(team).not.toMatch(/page_size\s*:\s*5000/i);
    expect(team).not.toContain('useVisits(');
    expect(team).toContain('page_size: tamanhoPaginaDistribuicao');
    expect(team).toContain('useTeamOperationalSummary(inicioMes, fimMes)');
    expect(team).toContain('paginaDistribuicao');
    expect(team).toContain('totalPaginasDistribuicao');
  });

  it('obtém os números da equipe por RPC no ambiente real e preserva os critérios de resultado', () => {
    const summary = functionBody(api, 'export async function getTeamOperationalSummary(');
    expect(summary).toContain("rpc('fn_team_operational_summary'");
    expect(summary).toContain('p_date_from: dateFrom');
    expect(summary).toContain('p_date_to: dateTo');
    expect(migration).toContain('SECURITY INVOKER');
    expect(migration).toContain('v.scheduled_date BETWEEN p_date_from AND p_date_to');
    for (const result of [
      'CADASTRO_FEITO_NA_VISITA',
      'CADASTRO_REALIZADO_NO_CAD',
      'ATUALIZACAO_FEITA_NA_VISITA',
      'ATUALIZACAO_REALIZADA_NO_CAD',
      'CASA_FECHADA',
      'ENDERECO_NAO_ENCONTRADO',
      'MUDOU_DE_ENDERECO',
      'VIAJANDO',
    ]) expect(migration).toContain(result);
    expect(migration).toContain('ORDER BY vr.created_at DESC, vr.id DESC');
  });

  it('não abre a RPC de agregação para anon ou PUBLIC', () => {
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.fn_team_operational_summary\(date, date\) FROM PUBLIC, anon/i);
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.fn_team_operational_summary\(date, date\) TO authenticated/i);
  });
});

describe('Fase 4 — TOTP obrigatório no Master', () => {
  it('bloqueia a tela até existir TOTP verificado e sessão AAL2', () => {
    expect(mfaGate).not.toMatch(/Agora não|opcional|setMostrarOpcao|mostrarOpcao|cancelarConfiguracao/i);
    expect(mfaGate).toContain("fator.status === 'verified'");
    expect(mfaGate).toContain("nivel.currentLevel === 'aal2'");
    expect(mfaGate).toContain("if (etapa === 'liberado') return <>{children}</>;");
    expect(mfaGate).toContain('return null;');
  });

  it('protege também as RPCs Master no Postgres, exigindo AAL2 e TOTP verificado', () => {
    const start = migration.indexOf('CREATE OR REPLACE FUNCTION public.fn_is_super_admin()');
    const end = migration.indexOf('$function$;', start);
    const superAdmin = migration.slice(start, end < 0 ? migration.length : end);
    expect(superAdmin).toContain("auth.jwt() ->> 'aal'");
    expect(superAdmin).toContain("= 'aal2'");
    expect(superAdmin).toContain('auth.mfa_factors');
    expect(superAdmin).toContain("factor.factor_type::text = 'totp'");
    expect(superAdmin).toContain("factor.status::text = 'verified'");
    expect(superAdmin).toContain("ur.role = 'super_admin'::public.app_role");
    expect(superAdmin).toContain('p.active = true');
    expect(superAdmin).toContain('p.organization_id IS NULL');
  });

  it('preserva o nome da migration de LGPD já aplicado pelo Supabase', () => {
    expect(phase3Migration).toContain('CREATE POLICY citizens_select');
    expect(phase3Migration).toContain('CREATE POLICY visits_select');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.fn_is_super_admin()');
  });

  it('não introduz tabelas, colunas, índices ou triggers novos', () => {
    expect(migration).not.toMatch(/CREATE\s+TABLE|ALTER\s+TABLE|ADD\s+COLUMN|CREATE\s+(UNIQUE\s+)?INDEX|CREATE\s+TRIGGER/i);
  });
});
