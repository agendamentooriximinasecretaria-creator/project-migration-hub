import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadUserInput } from './cad-user-schema';

// CAD Visita's imported SQL contract. Keep it separate from connection-generated
// types, which may contain an empty public schema after connecting a project.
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
  role: CadUserInput['role'];
  created_at: string;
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
    };
    Views: Record<never, never>;
    Functions: {
      fn_is_admin: { Args: Record<never, never>; Returns: boolean };
      fn_current_org: { Args: Record<never, never>; Returns: string | null };
    };
    Enums: { app_role: CadUserInput['role'] };
    CompositeTypes: Record<never, never>;
  };
};

// A type-only boundary: preserve the original client, credentials and RLS.
export function cadUsersClient(client: SupabaseClient<Database>): SupabaseClient<CadUsersDatabase> {
  return client as unknown as SupabaseClient<CadUsersDatabase>;
}