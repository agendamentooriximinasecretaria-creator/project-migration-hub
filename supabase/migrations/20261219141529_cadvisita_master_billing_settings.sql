CREATE TABLE IF NOT EXISTS public.master_billing_settings (
  id TEXT PRIMARY KEY DEFAULT 'platform' CHECK (id = 'platform'),
  recipient_name TEXT,
  recipient_document TEXT,
  pix_key TEXT,
  bank_name TEXT,
  bank_branch TEXT,
  bank_account TEXT,
  billing_contact TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.master_billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_billing_settings FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.master_billing_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.master_billing_settings TO service_role;

DROP POLICY IF EXISTS master_billing_settings_service_role ON public.master_billing_settings;
CREATE POLICY master_billing_settings_service_role
ON public.master_billing_settings
FOR ALL TO service_role
USING (true)
WITH CHECK (true);
