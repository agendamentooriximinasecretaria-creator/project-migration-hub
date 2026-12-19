import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { AppRole } from '@/cad/lib/types';

type ProfileRow = {
  id: string;
  organization_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};
type RoleRow = {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
};
export type OrganizationRow = {
  id: string;
  slug: string;
  name: string;
  acronym: string | null;
  city: string | null;
  state: string | null;
  status: 'active' | 'suspended';
  is_template: boolean;
  organization_type: 'public' | 'private';
  plan_id: string | null;
  plan_name: string;
  monthly_fee: number;
  billing_cycle: 'monthly' | 'annual' | 'exempt';
  due_day: number | null;
  max_users: number;
  contract_notes: string | null;
  created_at: string;
};

type ExistingPublic = Database['public'];
export type CadUsersDatabase = Omit<Database, 'public'> & {
  public: Omit<ExistingPublic, 'Tables' | 'Functions' | 'Enums'> & {
    Tables: Omit<ExistingPublic['Tables'], 'profiles' | 'user_roles' | 'organizations'> & {
      profiles: {
        Row: ProfileRow;
        Insert: Pick<ProfileRow, 'id' | 'full_name' | 'email'> & Partial<ProfileRow>;
        Update: Partial<ProfileRow>;
        Relationships: ExistingPublic['Tables']['profiles']['Relationships'];
      };
      user_roles: {
        Row: RoleRow;
        Insert: Pick<RoleRow, 'user_id' | 'role'> & Partial<RoleRow>;
        Update: Partial<RoleRow>;
        Relationships: ExistingPublic['Tables']['user_roles']['Relationships'];
      };
      organizations: {
        Row: OrganizationRow;
        Insert: Pick<OrganizationRow, 'slug' | 'name'> & Partial<OrganizationRow>;
        Update: Partial<OrganizationRow>;
        Relationships: ExistingPublic['Tables']['organizations']['Relationships'];
      };
    };
    Functions: ExistingPublic['Functions'] & {
      fn_is_super_admin: { Args: Record<never, never>; Returns: boolean };
      fn_current_org: { Args: Record<never, never>; Returns: string | null };
      fn_is_admin: { Args: Record<never, never>; Returns: boolean };
      fn_provision_cad_user: { Args: { p_user_id: string; p_full_name: string; p_email: string; p_phone: string; p_role: AppRole; p_organization_id: string | null }; Returns: string };
    };
    Enums: Omit<ExistingPublic['Enums'], 'app_role'> & {
      app_role: ExistingPublic['Enums']['app_role'] | 'super_admin';
    };
  };
};

export function cadUsersClient(client: SupabaseClient<Database>): SupabaseClient<CadUsersDatabase> {
  return client as unknown as SupabaseClient<CadUsersDatabase>;
}
