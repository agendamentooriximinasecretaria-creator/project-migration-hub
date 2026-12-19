-- CADvisita SaaS 30: registrar data explícita da última entrevista/atualização do CadÚnico.
-- Não usar citizens.updated_at como substituto: alterações internas não comprovam atualização federal.
ALTER TABLE public.citizens ADD COLUMN IF NOT EXISTS cadunico_last_updated_at DATE;
CREATE INDEX IF NOT EXISTS citizens_org_cadunico_last_updated_idx ON public.citizens(organization_id,cadunico_last_updated_at);
