BEGIN;

-- Agrega a carga de trabalho e a produtividade do mês no próprio PostgreSQL.
-- SECURITY INVOKER é intencional: as policies RLS de team_members, service_cases,
-- visits e visit_results continuam limitando os dados da sessão solicitante.
CREATE OR REPLACE FUNCTION public.fn_team_operational_summary(
  p_date_from date,
  p_date_to date
)
RETURNS TABLE (
  team_member_id uuid,
  pending_cases bigint,
  completed_visits bigint,
  success_visits bigint,
  difficulty_visits bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $function$
  WITH organization_scope AS (
    SELECT public.fn_current_org() AS organization_id
  ),
  pending_by_member AS (
    SELECT
      sc.assigned_to AS team_member_id,
      COUNT(*)::bigint AS pending_cases
    FROM public.service_cases sc
    JOIN organization_scope org
      ON org.organization_id = sc.organization_id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND sc.deleted_at IS NULL
      AND sc.assigned_to IS NOT NULL
      -- Mantém a regra atual da tela Equipe: toda atribuição não realizada
      -- integra a carga, inclusive status cancelado, sem alterar o critério legado.
      AND sc.visit_status <> 'realizado'::public.visit_status
    GROUP BY sc.assigned_to
  ),
  visits_with_latest_result AS (
    SELECT
      v.id,
      v.interviewer_id,
      v.status,
      latest_result.result
    FROM public.visits v
    JOIN organization_scope org
      ON org.organization_id = v.organization_id
    LEFT JOIN LATERAL (
      SELECT vr.result
      FROM public.visit_results vr
      WHERE vr.visit_id = v.id
      ORDER BY vr.created_at DESC, vr.id DESC
      LIMIT 1
    ) latest_result ON true
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p_date_from IS NOT NULL
      AND p_date_to IS NOT NULL
      AND p_date_to >= p_date_from
      AND v.scheduled_date BETWEEN p_date_from AND p_date_to
      AND v.interviewer_id IS NOT NULL
  ),
  visits_by_member AS (
    SELECT
      v.interviewer_id AS team_member_id,
      COUNT(*) FILTER (
        WHERE v.status = 'realizado'::public.visit_status
      )::bigint AS completed_visits,
      COUNT(*) FILTER (
        WHERE v.status = 'realizado'::public.visit_status
          AND v.result = ANY (ARRAY[
            'CADASTRO_FEITO_NA_VISITA',
            'CADASTRO_REALIZADO_NO_CAD',
            'ATUALIZACAO_FEITA_NA_VISITA',
            'ATUALIZACAO_REALIZADA_NO_CAD'
          ]::text[])
      )::bigint AS success_visits,
      COUNT(*) FILTER (
        WHERE v.status = 'realizado'::public.visit_status
          AND v.result = ANY (ARRAY[
            'CASA_FECHADA',
            'ENDERECO_NAO_ENCONTRADO',
            'MUDOU_DE_ENDERECO',
            'VIAJANDO'
          ]::text[])
      )::bigint AS difficulty_visits
    FROM visits_with_latest_result v
    GROUP BY v.interviewer_id
  )
  SELECT
    tm.id AS team_member_id,
    COALESCE(pending.pending_cases, 0)::bigint AS pending_cases,
    COALESCE(visits.completed_visits, 0)::bigint AS completed_visits,
    COALESCE(visits.success_visits, 0)::bigint AS success_visits,
    COALESCE(visits.difficulty_visits, 0)::bigint AS difficulty_visits
  FROM public.team_members tm
  JOIN organization_scope org
    ON org.organization_id = tm.organization_id
  LEFT JOIN pending_by_member pending
    ON pending.team_member_id = tm.id
  LEFT JOIN visits_by_member visits
    ON visits.team_member_id = tm.id
  WHERE (SELECT auth.uid()) IS NOT NULL
  ORDER BY tm.full_name;
$function$;

REVOKE ALL ON FUNCTION public.fn_team_operational_summary(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_team_operational_summary(date, date) TO authenticated;

-- MFA TOTP obrigatório no backend: nenhuma operação Master autenticada pode
-- usar o papel super_admin enquanto o token não comprovar AAL2.
-- Esta função é usada pelas RPCs críticas e substitui o antigo opt-in de TOTP.
CREATE OR REPLACE FUNCTION public.fn_is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT
    COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    AND EXISTS (
      SELECT 1
      FROM auth.mfa_factors factor
      WHERE factor.user_id = (SELECT auth.uid())
        AND factor.factor_type::text = 'totp'
        AND factor.status::text = 'verified'
    )
    AND EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'super_admin'::public.app_role
        AND p.active = true
        AND p.organization_id IS NULL
    );
$function$;

COMMENT ON FUNCTION public.fn_is_super_admin() IS
  'Autoriza operações globais somente para Super Admin ativo com TOTP verificado e sessão AAL2.';

COMMIT;
