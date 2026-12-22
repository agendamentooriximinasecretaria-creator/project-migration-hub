import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { cadMasterPixSettingsSchema, cadOrganizationAdminSchema, cadOrganizationAdminUpdateSchema, cadOrganizationAdminsListSchema, cadOrganizationModulesSchema, cadOrganizationOnboardingSchema, cadOrganizationPlanCreateSchema, cadOrganizationPlanUpdateSchema, cadOrganizationSchema, cadOrganizationStatusSchema, cadOrganizationUpdateSchema } from './cad-organization-schema';

export const getCadMasterMetrics = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getAuthorizedCadMasterMetrics } = await import('./cad-organizations.server');
    return getAuthorizedCadMasterMetrics(context.supabase);
  });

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

export const updateCadOrganization = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationUpdateSchema)
  .handler(async ({ data, context }) => {
    const { updateAuthorizedCadOrganization } = await import('./cad-organizations.server');
    return updateAuthorizedCadOrganization(data, context.supabase);
  });

export const createCadOrganizationAdmin = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationAdminSchema)
  .handler(async ({ data, context }) => {
    const { createAuthorizedCadOrganizationAdmin } = await import('./cad-organizations.server');
    return createAuthorizedCadOrganizationAdmin(data, context.supabase);
  });



export const listCadOrganizationAdmins = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationAdminsListSchema)
  .handler(async ({ data, context }) => {
    const { listAuthorizedCadOrganizationAdmins } = await import('./cad-organizations.server');
    return listAuthorizedCadOrganizationAdmins(data.organization_id, context.supabase);
  });

export const updateCadOrganizationAdmin = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationAdminUpdateSchema)
  .handler(async ({ data, context }) => {
    const { updateAuthorizedCadOrganizationAdmin } = await import('./cad-organizations.server');
    return updateAuthorizedCadOrganizationAdmin(data, context.supabase);
  });

export const listCadOrganizationPlans = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listAuthorizedCadOrganizationPlans } = await import('./cad-organization-plans.server');
    return listAuthorizedCadOrganizationPlans(context.supabase);
  });

export const createCadOrganizationPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationPlanCreateSchema)
  .handler(async ({ data, context }) => {
    const { createAuthorizedCadOrganizationPlan } = await import('./cad-organization-plans.server');
    return createAuthorizedCadOrganizationPlan(data, context.supabase);
  });

export const updateCadOrganizationPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadOrganizationPlanUpdateSchema)
  .handler(async ({ data, context }) => {
    const { updateAuthorizedCadOrganizationPlan } = await import('./cad-organization-plans.server');
    return updateAuthorizedCadOrganizationPlan(data, context.supabase);
  });


export const getCadMasterPixSettings = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getAuthorizedCadMasterPixSettings } = await import('./cad-organizations.server');
    return getAuthorizedCadMasterPixSettings(context.supabase);
  });

export const updateCadMasterPixSettings = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(cadMasterPixSettingsSchema)
  .handler(async ({ data, context }) => {
    const { updateAuthorizedCadMasterPixSettings } = await import('./cad-organizations.server');
    return updateAuthorizedCadMasterPixSettings(data, context.supabase);
  });


export const seedDefaultCadOrganizationPlans = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { seedDefaultCadOrganizationPlans: seed } = await import('./cad-organization-plans.server');
    return seed(context.supabase);
  });

export const updateCadOrganizationModules=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator(cadOrganizationModulesSchema).handler(async({data,context})=>{
  const{updateAuthorizedCadOrganizationModules}=await import('./cad-organizations.server');
  return updateAuthorizedCadOrganizationModules(data,context.supabase);
 });
export const updateCadOrganizationOnboarding=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator(cadOrganizationOnboardingSchema).handler(async({data,context})=>{
  const{updateAuthorizedCadOrganizationOnboarding}=await import('./cad-organizations.server');
  return updateAuthorizedCadOrganizationOnboarding(data,context.supabase);
 });
