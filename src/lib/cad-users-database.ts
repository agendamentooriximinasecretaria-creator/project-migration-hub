import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadUserInput } from './cad-user-schema';

type ProfileRow = {
  id: string; organization_id: string | null; full_name: string; email: string;
  phone: string | null; active: boolean; created_at: string; updated_at: string;
};
type RoleRow = { id: string; user_id: string; role: CadUserInput['role']; created_at: string };
export type OrganizationRow = {
  id: string; slug: string; name: string; acronym: string | null; city: string | null;
  state: string | null; status: 'active' | 'suspended'; created_at: string;
};

export type CadUsersDatabase = Omit<Database, 'public'> & {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Pick<ProfileRow, 'id' | 'full_name' | 'email'> & Partial<ProfileRow>;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      user_roles: {
        Row: RoleRow;
        Insert: Pick<RoleRow, 'user_id' | 'role'> & Partial<RoleRow>;
        Update: Partial<RoleRow>;
        Relationships: [];
      };
      organizations: {
        Row: OrganizationRow;
        Insert: Pick<OrganizationRow, 'slug' | 'name'> & Partial<OrganizationRow>;
        Update: Partial<OrganizationRow>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      fn_is_admin: { Args: Record<never, never>; Returns: boolean };
      fn_is_super_admin: { Args: Record<never, never>; Returns: boolean };
      fn_current_org: { Args: Record<never, never>; Returns: string | null };
    };
    Enums: { app_role: CadUserInput['role'] | 'super_admin' };
    CompositeTypes: Record<never, never>;
  };
};

export function cadUsersClient(client: SupabaseClient<Database>): SupabaseClient<CadUsersDatabase> {
  return client as unknown as SupabaseClient<CadUsersDatabase>;
}
