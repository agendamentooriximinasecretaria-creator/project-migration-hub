import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { cadOrganizationSchema, cadOrganizationStatusSchema } from './cad-organization-schema';

export const listCadOrganizations = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listAuthorizedCadOrganizations } = await import('./cad-organizations.server');
    return listAuthorizedCadOrganizations(context.supabase);
  });

export const createCadOrganization = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationSchema)
  .handler(async ({ data, context }) => {
    const { createAuthorizedCadOrganization } = await import('./cad-organizations.server');
    return createAuthorizedCadOrganization(data, context.supabase);
  });

export const updateCadOrganizationStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationStatusSchema)
  .handler(async ({ data, context }) => {
    const { updateAuthorizedCadOrganizationStatus } = await import('./cad-organizations.server');
    return updateAuthorizedCadOrganizationStatus(data.id, data.status, context.supabase);
  });
