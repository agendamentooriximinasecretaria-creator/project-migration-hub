> **ARQUIVO HISTÓRICO — SUPERADO (18/12/2026).** Este documento registra um plano anterior e não representa o estado atual. O schema SaaS foi aplicado ao Supabase externo; os 18 scripts originais foram recuperados do histórico remoto e versionados em `supabase/migrations/`. O estado atual está em `docs/SAAS_MULTI_TENANT_SCHEMA.md`, `docs/REMOTE_MIGRATION_HISTORY.md` e `docs/RELEASE_READINESS.md`. Não execute novamente os comandos deste plano sobre a base existente.

# Plano: schema multi-organização do CADvisita.app (somente banco)

Nada foi executado. Escopo: schema, funções e policies do Supabase externo, aplicados depois pelo fluxo gerenciado, uma migration por aprovação. Nenhum arquivo de aplicação muda.

## Estado atual confirmado (consultas de leitura de hoje)

- `organizations` tem só `id, name, acronym, city, state, created_at`; uma linha: `00000000-0000-4000-8000-000000000001`, SEMAS, Terra Santa/PA.
- `app_role` tem seis valores; `fn_is_super_admin()` não existe (o servidor já a chama).
- Base vazia: 0 perfis, 0 papéis, 0 cidadãos, 0 casos, 0 identidades importadas. Janela de menor risco.
- `fn_handle_new_user` grava o UUID de Terra Santa e o papel `consulta` em todo cadastro novo; `profiles.active` tem default `false`.
- `rls_auto_enable()` tem ACL nula (EXECUTE implícito para PUBLIC); dono `postgres`; event trigger `ensure_rls`.
- Tabelas filhas (`citizen_addresses`, `case_events`, `visit_results`, `user_roles`) já validam o tenant pelo pai.
- Falhas encontradas:
  1. `profiles_update_self` + `fn_protect_profile_access` deixam um admin municipal trocar o próprio `organization_id`.
  2. `visits`/`appointments`/`service_cases` não conferem se `case_id`, `citizen_id`, `assigned_to` etc. são do mesmo tenant; com um UUID alheio, os triggers DEFINER gravam evento/resultado em caso de outra organização.
  3. `audit_logs_select` mostra linhas com `organization_id IS NULL` a auditores de qualquer tenant.
  4. `organizations_admin` permite UPDATE pelo admin municipal (o app não usa).
- Não consegui ler os GRANTs de tabela com o papel de leitura; os GRANTs abaixo são idempotentes e entram na homologação.

## Ordem de aplicação

```text
M1 enum -> M2 organizations -> M3 funções/triggers -> M4 policies/grants -> homologação -> bootstrap controlado
```

### M1 — enum (sozinha; o valor só é utilizável após o commit)
```sql
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'super_admin';
```

### M2 — organizations
```sql
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
UPDATE public.organizations SET slug='terra-santa-semas'
 WHERE id='00000000-0000-4000-8000-000000000001' AND slug IS NULL;
ALTER TABLE public.organizations
  ALTER COLUMN slug SET NOT NULL,
  ADD CONSTRAINT organizations_slug_key UNIQUE (slug),
  ADD CONSTRAINT organizations_slug_fmt CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT organizations_status_chk CHECK (status IN ('active','suspended'));
```

### M3 — funções e triggers
```sql
CREATE FUNCTION public.fn_is_super_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.profiles p ON p.id=ur.user_id
  WHERE ur.user_id=auth.uid() AND ur.role='super_admin' AND p.active AND p.organization_id IS NULL); $$;

-- organização suspensa => NULL => toda policy de tenant nega
CREATE OR REPLACE FUNCTION public.fn_current_org() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p.organization_id FROM public.profiles p JOIN public.organizations o ON o.id=p.organization_id
  WHERE p.id=auth.uid() AND p.active AND o.status='active'; $$;

-- cadastro novo: sem organização, sem papel, inativo
CREATE OR REPLACE FUNCTION public.fn_handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 INSERT INTO public.profiles(id,organization_id,full_name,email,phone,active)
 VALUES(new.id,NULL,coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),split_part(new.email,'@',1)),
        new.email,new.raw_user_meta_data->>'phone',false)
 ON CONFLICT(id) DO UPDATE SET email=excluded.email;
 RETURN new; END $$;  -- metadata só para nome/telefone, nunca papel ou organização

CREATE OR REPLACE FUNCTION public.fn_protect_profile_access() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$ DECLARE v_sa boolean; BEGIN
 IF auth.uid() IS NOT NULL AND new.organization_id IS DISTINCT FROM old.organization_id THEN
  RAISE EXCEPTION 'Organização do perfil só é definida pelo servidor.'; END IF;
 IF auth.uid() IS NOT NULL AND NOT public.fn_is_admin()
    AND (new.active IS DISTINCT FROM old.active OR new.email IS DISTINCT FROM old.email) THEN
  RAISE EXCEPTION 'Somente administrador pode alterar acesso.'; END IF;
 v_sa:=EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=new.id AND role='super_admin');
 IF v_sa AND new.organization_id IS NOT NULL THEN RAISE EXCEPTION 'Super Admin não pertence a organização.'; END IF;
 IF new.active AND new.organization_id IS NULL AND NOT v_sa THEN RAISE EXCEPTION 'Perfil sem organização não pode ser ativado.'; END IF;
 RETURN new; END $$;

CREATE FUNCTION public.fn_guard_user_roles() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb:=coalesce(to_jsonb(new),to_jsonb(old)); v_org uuid; BEGIN
 IF auth.uid() IS NOT NULL AND 'super_admin' IN (to_jsonb(new)->>'role',to_jsonb(old)->>'role') THEN
  RAISE EXCEPTION 'Papel global só por procedimento controlado.'; END IF;
 IF tg_op<>'DELETE' THEN
  SELECT organization_id INTO v_org FROM public.profiles WHERE id=new.user_id;
  IF new.role='super_admin' AND v_org IS NOT NULL THEN RAISE EXCEPTION 'Super Admin exige perfil sem organização.'; END IF;
  IF new.role<>'super_admin' AND EXISTS(SELECT 1 FROM public.user_roles
     WHERE user_id=new.user_id AND role='super_admin') THEN RAISE EXCEPTION 'Papéis global e municipal não se misturam.'; END IF;
 END IF;
 RETURN CASE WHEN tg_op='DELETE' THEN old ELSE new END; END $$;
CREATE TRIGGER trg_guard_user_roles BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
 FOR EACH ROW EXECUTE FUNCTION public.fn_guard_user_roles();

-- pai no mesmo tenant; INVOKER: pai invisível pela RLS também falha
CREATE FUNCTION public.fn_enforce_parent_org() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$ DECLARE i int; v_id uuid; v_org uuid; BEGIN
 FOR i IN 0..(tg_nargs/2-1) LOOP
  v_id:=(to_jsonb(new)->>tg_argv[i*2])::uuid;
  IF v_id IS NOT NULL THEN
   EXECUTE format('SELECT organization_id FROM public.%I WHERE id=$1',tg_argv[i*2+1]) INTO v_org USING v_id;
   IF v_org IS DISTINCT FROM new.organization_id THEN
    RAISE EXCEPTION 'Registro relacionado (%) pertence a outra organização.',tg_argv[i*2]; END IF;
  END IF;
 END LOOP; RETURN new; END $$;
CREATE TRIGGER trg_parent_org BEFORE INSERT OR UPDATE ON public.service_cases FOR EACH ROW EXECUTE FUNCTION
 public.fn_enforce_parent_org('citizen_id','citizens','assigned_to','team_members','reception_id','team_members','reference_year_id','reference_years');
CREATE TRIGGER trg_parent_org BEFORE INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION
 public.fn_enforce_parent_org('case_id','service_cases','assigned_to','team_members');
CREATE TRIGGER trg_parent_org BEFORE INSERT OR UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION
 public.fn_enforce_parent_org('case_id','service_cases','appointment_id','appointments','interviewer_id','team_members');
CREATE TRIGGER trg_parent_org BEFORE INSERT OR UPDATE ON public.team_members FOR EACH ROW EXECUTE FUNCTION
 public.fn_enforce_parent_org('profile_id','profiles');
CREATE TRIGGER trg_parent_org BEFORE INSERT OR UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION
 public.fn_enforce_parent_org('user_id','profiles');

-- métricas globais: só contagens, sem PII
CREATE FUNCTION public.fn_master_metrics() RETURNS TABLE(organization_id uuid,slug text,name text,status text,
 users bigint,active_users bigint,citizens bigint,cases bigint,visits_done bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.fn_is_super_admin() THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 RETURN QUERY SELECT o.id,o.slug,o.name,o.status,
  (SELECT count(*) FROM public.profiles p WHERE p.organization_id=o.id),
  (SELECT count(*) FROM public.profiles p WHERE p.organization_id=o.id AND p.active),
  (SELECT count(*) FROM public.citizens c WHERE c.organization_id=o.id AND c.active),
  (SELECT count(*) FROM public.service_cases s WHERE s.organization_id=o.id AND s.deleted_at IS NULL),
  (SELECT count(*) FROM public.service_cases s WHERE s.organization_id=o.id AND s.deleted_at IS NULL AND s.visit_status='realizado')
  FROM public.organizations o ORDER BY o.name; END $$;
```
Em `fn_link_verified_import`, incluir logo após localizar a identidade: `IF v_import.role='super_admin' OR v_import.organization_id IS NULL THEN RETURN new; END IF;` (importação nunca concede papel global).

### M4 — policies, grants e revogações
```sql
DROP POLICY organizations_select ON public.organizations;
DROP POLICY organizations_admin  ON public.organizations;
CREATE POLICY organizations_select ON public.organizations FOR SELECT TO authenticated USING (
 public.fn_is_super_admin() OR id=(SELECT p.organization_id FROM public.profiles p WHERE p.id=auth.uid() AND p.active));
CREATE POLICY organizations_master_insert ON public.organizations FOR INSERT TO authenticated WITH CHECK (public.fn_is_super_admin());
CREATE POLICY organizations_master_update ON public.organizations FOR UPDATE TO authenticated
 USING (public.fn_is_super_admin()) WITH CHECK (public.fn_is_super_admin());
GRANT SELECT, INSERT, UPDATE ON public.organizations TO authenticated;  -- sem DELETE

DROP POLICY user_roles_admin ON public.user_roles;
CREATE POLICY user_roles_admin ON public.user_roles FOR ALL TO authenticated
 USING (role<>'super_admin' AND public.fn_is_admin() AND EXISTS(SELECT 1 FROM public.profiles p
        WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()))
 WITH CHECK (role<>'super_admin' AND public.fn_is_admin() AND EXISTS(SELECT 1 FROM public.profiles p
        WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()));

DROP POLICY audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated USING (
 (public.fn_can_audit() AND organization_id=public.fn_current_org())
 OR (public.fn_is_super_admin() AND (organization_id IS NULL OR table_name='organizations')));

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_is_super_admin(), public.fn_master_metrics() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.fn_is_super_admin(), public.fn_master_metrics() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.fn_guard_user_roles(), public.fn_enforce_parent_org() FROM PUBLIC, anon, authenticated;
```
Policies operacionais e de `profiles` ficam como estão: o Master tem `fn_current_org()` nulo, logo não lê nem grava dados municipais nem perfis alheios. Event triggers não checam EXECUTE, então `ensure_rls` segue ativo.

## Revisão individual de SECURITY DEFINER

| Função | Decisão |
|---|---|
| `fn_current_org`, `fn_has_role`, `fn_is_admin`, `fn_can_manage/write/audit` | Manter DEFINER (evitam recursão de RLS); sem parâmetro de identidade |
| `fn_is_super_admin`, `fn_master_metrics` (novas) | DEFINER, `search_path=public`, checagem interna |
| `fn_excluir_caso`, `fn_restaurar_caso` | Manter; já checam papel e tenant |
| `fn_gerar_notificacoes_pendencias` | Manter; incluir `IF NOT fn_can_write()` (hoje `consulta` pode disparar) — confirmar na revisão |
| `fn_audit`, `fn_case_event`, `fn_touch_caso`, `fn_gera_protocolo`, `fn_endereco_atual`, `fn_aplicar_resultado_visita` | Manter; só trigger, sem EXECUTE; passam a ser protegidas por `trg_parent_org` |
| `fn_handle_new_user`, `fn_link_verified_import`, `fn_guard_user_roles` | Manter; só trigger |
| `rls_auto_enable` | Manter; revogar EXECUTE |

## Matriz de homologação (org A = Terra Santa, org B = teste)

| Cenário | Esperado |
|---|---|
| A faz SELECT em citizens, cases, visits, appointments, notifications, lookups, team, import_batches de B | 0 linhas |
| A faz INSERT/UPDATE com `organization_id` de B | negado |
| A faz DELETE em qualquer tabela de B | negado |
| A insere visita/agendamento/caso com `case_id`/`citizen_id`/`assigned_to` de B | erro do trigger; nenhum evento em B |
| A lê/grava endereço, resultado de visita ou evento ligado a pai de B | 0 linhas / negado |
| Admin A lê perfis/papéis de B; muda o próprio `organization_id` | 0 linhas; erro |
| Admin A insere ou altera papel para `super_admin` | negado (policy e trigger) |
| Cadastro novo | perfil inativo, sem organização, sem papel, sem dados |
| Ativar perfil sem organização | erro |
| B suspensa | usuários de B veem só o status da organização; nenhuma leitura/escrita |
| Perfil inativo | sem acesso |
| Master lê/grava tabela operacional | 0 linhas / negado |
| Master lista, cria, edita, suspende organização; `fn_master_metrics` | permitido; municipal é negado |
| Criação do 1º admin de B pelo servidor | perfil ativo em B, papel `admin`; falha desfaz tudo |
| Auditor A lê auditoria sem organização | 0 linhas |
| anon em qualquer tabela/função; `rls_auto_enable()` por anon/authenticated | negado; tabela nova nasce com RLS |
| Fila offline gravada por A, sincronizada na sessão de B | rejeitada pelo banco |

## Riscos

- O painel de organizações já depende de `fn_is_super_admin`, `slug` e `status`; só funciona depois de M1–M4.
- "Primeiro acesso" passa a criar conta sem papel nem organização; conferir a tela para esse usuário e decidir se o cadastro público é desligado nas configurações de Auth.
- Suspensão zera `fn_current_org()`: criação de usuários pelo servidor nessa organização também falha (desejado).
- `trg_parent_org` pode rejeitar importações com vínculos inconsistentes — efeito pretendido.
- Valor de enum não pode ser removido.

## Rollback compatível

- M4: recriar as três policies com as expressões atuais listadas acima; `GRANT EXECUTE ... rls_auto_enable() TO PUBLIC` se necessário.
- M3: `DROP TRIGGER trg_parent_org/trg_guard_user_roles`; restaurar os corpos de `fn_current_org`, `fn_handle_new_user`, `fn_protect_profile_access`, `fn_link_verified_import` de `.lovable/migrate-external-project/cloud-schema.sql`.
- M2: colunas podem permanecer; se preciso, remover só as constraints.
- M1: `super_admin` fica no enum sem uso. Nenhum passo apaga dados; o UUID e os dados de Terra Santa não são tocados.

## Bootstrap do primeiro Super Admin (fora deste plano)

Não é criado por migration. Depois da homologação, em passo aprovado à parte, executado no SQL Editor com identidade conferida: perfil inativo com `organization_id NULL` -> papel `super_admin` -> ativar, com registro em `audit_logs`.
