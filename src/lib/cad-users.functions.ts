import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { cadUserSchema } from './cad-user-schema';
export const createCadUser = createServerFn({ method: 'POST' })
 .middleware([requireSupabaseAuth])
 .inputValidator(cadUserSchema)
 .handler(async ({data,context}) => { const {createAuthorizedCadUser}=await import('./cad-users.server'); return createAuthorizedCadUser(data,context.supabase); });
