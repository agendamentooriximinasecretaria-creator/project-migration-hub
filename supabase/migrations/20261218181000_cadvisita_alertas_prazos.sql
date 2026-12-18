BEGIN;

CREATE OR REPLACE FUNCTION public.fn_gerar_notificacoes_pendencias()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer := 0;
BEGIN
  IF NOT public.fn_can_manage() THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notifications(organization_id, user_id, title, message, type, link)
  SELECT
    c.organization_id,
    NULL,
    CASE
      WHEN c.situation = 'urgente' AND c.appointment_date IS NULL
        THEN 'Caso urgente aguardando agendamento há mais de 48 horas'
      WHEN c.visit_status IN ('pendente', 'reagendado') AND c.appointment_date < current_date
        THEN 'Visita em atraso'
      WHEN c.situation = 'urgente' THEN 'Caso urgente pendente'
      WHEN c.appointment_date < current_date THEN 'Visita em atraso'
      ELSE 'Visita pendente'
    END,
    c.protocol || ' — ' || COALESCE(ci.full_name, 'Cidadão')
      || CASE
        WHEN c.appointment_date IS NULL THEN ' · sem agendamento há mais de 48 horas'
        ELSE ' · agendado para ' || to_char(c.appointment_date, 'DD/MM/YYYY')
      END,
    CASE
      WHEN c.situation = 'urgente' THEN 'urgente'
      WHEN c.visit_status IN ('pendente', 'reagendado') AND c.appointment_date < current_date THEN 'atraso'
      WHEN c.appointment_date < current_date THEN 'atraso'
      ELSE 'pendente'
    END,
    '/casos/' || c.id
  FROM public.service_cases c
  JOIN public.citizens ci ON ci.id = c.citizen_id
  WHERE c.organization_id = public.fn_current_org()
    AND c.deleted_at IS NULL
    AND (
      (
        c.visit_status IN ('agendado', 'pendente', 'reagendado', 'nao_realizado')
        AND c.appointment_date IS NOT NULL
        AND c.appointment_date <= current_date
      )
      OR (
        c.situation = 'urgente'
        AND c.appointment_date IS NULL
        AND c.created_at <= now() - interval '48 hours'
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.organization_id = c.organization_id
        AND n.link = '/casos/' || c.id
        AND n.created_at::date = current_date
    )
  ORDER BY (c.situation = 'urgente') DESC, c.appointment_date NULLS FIRST, c.created_at
  LIMIT 150;

  GET DIAGNOSTICS v_total = ROW_COUNT;

  DELETE FROM public.notifications n
  USING public.service_cases c
  WHERE n.organization_id = public.fn_current_org()
    AND n.organization_id = c.organization_id
    AND n.link = '/casos/' || c.id
    AND n.type IN ('pendente', 'atraso', 'urgente')
    AND (
      c.deleted_at IS NOT NULL
      OR c.visit_status IN ('realizado', 'cancelado')
      OR (
        n.type = 'atraso'
        AND NOT (
          c.appointment_date < current_date
          AND c.visit_status IN ('agendado', 'pendente', 'reagendado', 'nao_realizado')
        )
      )
      OR (
        n.type = 'pendente'
        AND NOT (
          c.appointment_date <= current_date
          AND c.visit_status IN ('agendado', 'pendente', 'reagendado', 'nao_realizado')
        )
      )
      OR (n.type = 'urgente' AND c.situation IS DISTINCT FROM 'urgente')
    );

  RETURN v_total;
END;
$$;

COMMIT;
