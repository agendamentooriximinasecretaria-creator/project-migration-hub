export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          assigned_to: string | null
          case_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          organization_id: string
          scheduled_date: string | null
          scheduled_time: string | null
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          case_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          case_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "service_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          organization_id: string | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      case_events: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          case_id: string
          changed_fields: string[] | null
          created_at: string
          event_type: string
          id: number
          new_data: Json | null
          old_data: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          case_id: string
          changed_fields?: string[] | null
          created_at?: string
          event_type: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          case_id?: string
          changed_fields?: string[] | null
          created_at?: string
          event_type?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "case_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "service_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      citizen_addresses: {
        Row: {
          citizen_id: string
          city: string | null
          complement: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          id: string
          is_current: boolean
          neighborhood: string | null
          number: string | null
          state: string | null
          street: string | null
          street_type: string | null
        }
        ComputedFields: never
        Insert: {
          citizen_id: string
          city?: string | null
          complement?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          id?: string
          is_current?: boolean
          neighborhood?: string | null
          number?: string | null
          state?: string | null
          street?: string | null
          street_type?: string | null
        }
        Update: {
          citizen_id?: string
          city?: string | null
          complement?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          id?: string
          is_current?: boolean
          neighborhood?: string | null
          number?: string | null
          state?: string | null
          street?: string | null
          street_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "citizen_addresses_citizen_id_fkey"
            columns: ["citizen_id"]
            isOneToOne: false
            referencedRelation: "citizens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citizen_addresses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      citizen_dependents: {
        Row: {
          birth_date: string | null
          citizen_id: string
          cpf: string | null
          created_at: string
          full_name: string
          id: string
          is_pcd: boolean
          is_pregnant: boolean
          kinship: string
          nis: string | null
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          citizen_id: string
          cpf?: string | null
          created_at?: string
          full_name: string
          id?: string
          is_pcd?: boolean
          is_pregnant?: boolean
          kinship: string
          nis?: string | null
          organization_id: string
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          citizen_id?: string
          cpf?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_pcd?: boolean
          is_pregnant?: boolean
          kinship?: string
          nis?: string | null
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "citizen_dependents_citizen_id_fkey"
            columns: ["citizen_id"]
            isOneToOne: false
            referencedRelation: "citizens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citizen_dependents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      citizens: {
        Row: {
          active: boolean
          birth_date: string | null
          cadunico_last_updated_at: string | null
          cpf: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          full_name: string
          id: string
          mobile: string | null
          nis: string | null
          notes: string | null
          organization_id: string
          phone: string | null
          social_benefits: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          birth_date?: string | null
          cadunico_last_updated_at?: string | null
          cpf?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          full_name: string
          id?: string
          mobile?: string | null
          nis?: string | null
          notes?: string | null
          organization_id: string
          phone?: string | null
          social_benefits?: string[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          birth_date?: string | null
          cadunico_last_updated_at?: string | null
          cpf?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          full_name?: string
          id?: string
          mobile?: string | null
          nis?: string | null
          notes?: string | null
          organization_id?: string
          phone?: string | null
          social_benefits?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "citizens_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      form_drafts: {
        Row: {
          created_at: string
          draft_key: string
          expires_at: string
          form_type: string
          id: string
          organization_id: string
          payload: NonNullable<Json>
          revision: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_key: string
          expires_at?: string
          form_type: string
          id?: string
          organization_id: string
          payload: NonNullable<Json>
          revision?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          draft_key?: string
          expires_at?: string
          form_type?: string
          id?: string
          organization_id?: string
          payload?: NonNullable<Json>
          revision?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_drafts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_drafts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          created_at: string
          created_by: string | null
          duplicate_rows: number
          error_rows: number
          filename: string
          finished_at: string | null
          id: string
          imported_rows: number
          organization_id: string
          status: Database["public"]["Enums"]["import_status"]
          summary: Json | null
          total_rows: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          duplicate_rows?: number
          error_rows?: number
          filename: string
          finished_at?: string | null
          id?: string
          imported_rows?: number
          organization_id: string
          status?: Database["public"]["Enums"]["import_status"]
          summary?: Json | null
          total_rows?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duplicate_rows?: number
          error_rows?: number
          filename?: string
          finished_at?: string | null
          id?: string
          imported_rows?: number
          organization_id?: string
          status?: Database["public"]["Enums"]["import_status"]
          summary?: Json | null
          total_rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_batches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lookup_options: {
        Row: {
          active: boolean
          category: string
          color: string | null
          created_at: string
          id: string
          label: string
          organization_id: string
          sort_order: number
          value: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          color?: string | null
          created_at?: string
          id?: string
          label: string
          organization_id: string
          sort_order?: number
          value: string
        }
        Update: {
          active?: boolean
          category?: string
          color?: string | null
          created_at?: string
          id?: string
          label?: string
          organization_id?: string
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "lookup_options_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      master_billing_settings: {
        Row: {
          bank_account: string | null
          bank_branch: string | null
          bank_name: string | null
          billing_contact: string | null
          id: string
          pix_key: string | null
          recipient_document: string | null
          recipient_name: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          billing_contact?: string | null
          id?: string
          pix_key?: string | null
          recipient_document?: string | null
          recipient_name?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bank_account?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          billing_contact?: string | null
          id?: string
          pix_key?: string | null
          recipient_document?: string | null
          recipient_name?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      master_organization_requests: {
        Row: {
          actor_id: string
          auth_user_id: string
          created_at: string
          idempotency_key: string
          organization_id: string | null
          request_hash: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          auth_user_id: string
          created_at?: string
          idempotency_key: string
          organization_id?: string | null
          request_hash: string
          state?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          auth_user_id?: string
          created_at?: string
          idempotency_key?: string
          organization_id?: string | null
          request_hash?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_organization_requests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "master_organization_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      migration_identities: {
        Row: {
          active: boolean
          auth_user_id: string | null
          email: string
          full_name: string
          organization_id: string | null
          original_user_id: string
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          email: string
          full_name: string
          organization_id?: string | null
          original_user_id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          email?: string
          full_name?: string
          organization_id?: string | null
          original_user_id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "migration_identities_auth_user_id_fkey"
            columns: ["auth_user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "migration_identities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string | null
          organization_id: string
          read_at: string | null
          title: string
          type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          organization_id: string
          read_at?: string | null
          title: string
          type?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          organization_id?: string
          read_at?: string | null
          title?: string
          type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_license_audits: {
        Row: {
          actor_id: string | null
          changed_at: string
          changed_fields: string[]
          id: string
          new_values: Json | null
          old_values: Json | null
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          changed_at?: string
          changed_fields: string[]
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          organization_id: string
        }
        Update: {
          actor_id?: string | null
          changed_at?: string
          changed_fields?: string[]
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_license_audits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_plans: {
        Row: {
          billing_cycle: string
          created_at: string
          description: string | null
          due_day: number
          id: string
          is_active: boolean
          max_users: number
          monthly_fee: number
          name: string
          organization_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          created_at?: string
          description?: string | null
          due_day?: number
          id?: string
          is_active?: boolean
          max_users?: number
          monthly_fee?: number
          name: string
          organization_type: string
          updated_at?: string
        }
        Update: {
          billing_cycle?: string
          created_at?: string
          description?: string | null
          due_day?: number
          id?: string
          is_active?: boolean
          max_users?: number
          monthly_fee?: number
          name?: string
          organization_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          acronym: string | null
          billing_cycle: string
          cadunico_manager_name: string | null
          cadunico_total_families: number | null
          city: string | null
          contract_notes: string | null
          created_at: string
          due_day: number | null
          id: string
          is_template: boolean
          logo_url: string | null
          max_users: number
          module_cecad_import: boolean
          module_field_gps: boolean
          module_igd_pbf: boolean
          modules_configured_at: string | null
          monthly_fee: number
          name: string
          onboarding_completed_at: string | null
          onboarding_completed_by: string | null
          onboarding_notes: string | null
          organization_type: string
          plan_id: string | null
          plan_name: string
          prefeitura_cnpj: string | null
          slug: string
          social_assistance_fund_name: string | null
          social_assistance_secretary_name: string | null
          state: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          acronym?: string | null
          billing_cycle?: string
          cadunico_manager_name?: string | null
          cadunico_total_families?: number | null
          city?: string | null
          contract_notes?: string | null
          created_at?: string
          due_day?: number | null
          id?: string
          is_template?: boolean
          logo_url?: string | null
          max_users?: number
          module_cecad_import?: boolean
          module_field_gps?: boolean
          module_igd_pbf?: boolean
          modules_configured_at?: string | null
          monthly_fee?: number
          name: string
          onboarding_completed_at?: string | null
          onboarding_completed_by?: string | null
          onboarding_notes?: string | null
          organization_type?: string
          plan_id?: string | null
          plan_name?: string
          prefeitura_cnpj?: string | null
          slug: string
          social_assistance_fund_name?: string | null
          social_assistance_secretary_name?: string | null
          state?: string | null
          status?: string
        }
        Update: {
          acronym?: string | null
          billing_cycle?: string
          cadunico_manager_name?: string | null
          cadunico_total_families?: number | null
          city?: string | null
          contract_notes?: string | null
          created_at?: string
          due_day?: number | null
          id?: string
          is_template?: boolean
          logo_url?: string | null
          max_users?: number
          module_cecad_import?: boolean
          module_field_gps?: boolean
          module_igd_pbf?: boolean
          modules_configured_at?: string | null
          monthly_fee?: number
          name?: string
          onboarding_completed_at?: string | null
          onboarding_completed_by?: string | null
          onboarding_notes?: string | null
          organization_type?: string
          plan_id?: string | null
          plan_name?: string
          prefeitura_cnpj?: string | null
          slug?: string
          social_assistance_fund_name?: string | null
          social_assistance_secretary_name?: string | null
          state?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "organization_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string
          id: string
          monthly_visit_goal: number
          organization_id: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name: string
          id: string
          monthly_visit_goal?: number
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          monthly_visit_goal?: number
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_years: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string | null
          organization_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string | null
          organization_id: string
          year: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string | null
          organization_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "reference_years_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_cases: {
        Row: {
          appointment_date: string | null
          appointment_time: string | null
          assigned_to: string | null
          case_type: Database["public"]["Enums"]["case_type"]
          citizen_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          id: string
          legacy_id: string | null
          observation: string | null
          organization_id: string
          origin: string
          protocol: string
          reception_id: string | null
          reference_year_id: string | null
          result: string | null
          result_detail: string | null
          situation: Database["public"]["Enums"]["situation"] | null
          updated_at: string
          updated_by: string | null
          updated_by_name: string | null
          visit_status: Database["public"]["Enums"]["visit_status"]
        }
        ComputedFields: never
        Insert: {
          appointment_date?: string | null
          appointment_time?: string | null
          assigned_to?: string | null
          case_type: Database["public"]["Enums"]["case_type"]
          citizen_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          id?: string
          legacy_id?: string | null
          observation?: string | null
          organization_id: string
          origin?: string
          protocol: string
          reception_id?: string | null
          reference_year_id?: string | null
          result?: string | null
          result_detail?: string | null
          situation?: Database["public"]["Enums"]["situation"] | null
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
          visit_status?: Database["public"]["Enums"]["visit_status"]
        }
        Update: {
          appointment_date?: string | null
          appointment_time?: string | null
          assigned_to?: string | null
          case_type?: Database["public"]["Enums"]["case_type"]
          citizen_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          id?: string
          legacy_id?: string | null
          observation?: string | null
          organization_id?: string
          origin?: string
          protocol?: string
          reception_id?: string | null
          reference_year_id?: string | null
          result?: string | null
          result_detail?: string | null
          situation?: Database["public"]["Enums"]["situation"] | null
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
          visit_status?: Database["public"]["Enums"]["visit_status"]
        }
        Relationships: [
          {
            foreignKeyName: "service_cases_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_citizen_id_fkey"
            columns: ["citizen_id"]
            isOneToOne: false
            referencedRelation: "citizens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_reception_id_fkey"
            columns: ["reception_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_reference_year_id_fkey"
            columns: ["reference_year_id"]
            isOneToOne: false
            referencedRelation: "reference_years"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_cases_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          active: boolean
          created_at: string
          full_name: string
          id: string
          organization_id: string
          profile_id: string | null
          role_title: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          full_name: string
          id?: string
          organization_id: string
          profile_id?: string | null
          role_title?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          full_name?: string
          id?: string
          organization_id?: string
          profile_id?: string | null
          role_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_results: {
        Row: {
          accuracy: number | null
          captured_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          latitude: number | null
          longitude: number | null
          notes: string | null
          result: string
          signature_base64: string | null
          signed_by_cpf: string | null
          signed_by_name: string | null
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          captured_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          result: string
          signature_base64?: string | null
          signed_by_cpf?: string | null
          signed_by_name?: string | null
          visit_id: string
        }
        Update: {
          accuracy?: number | null
          captured_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          result?: string
          signature_base64?: string | null
          signed_by_cpf?: string | null
          signed_by_name?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_results_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_results_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          actual_date: string | null
          appointment_id: string | null
          case_id: string
          created_at: string
          created_by: string | null
          id: string
          interviewer_id: string | null
          notes: string | null
          organization_id: string
          scheduled_date: string | null
          scheduled_time: string | null
          status: Database["public"]["Enums"]["visit_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_date?: string | null
          appointment_id?: string | null
          case_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          interviewer_id?: string | null
          notes?: string | null
          organization_id: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["visit_status"]
          updated_at?: string
        }
        Update: {
          actual_date?: string | null
          appointment_id?: string | null
          case_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          interviewer_id?: string | null
          notes?: string | null
          organization_id?: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["visit_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "service_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_interviewer_id_fkey"
            columns: ["interviewer_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      fn_admin_current_org_commercial: {
        Args: Record<PropertyKey, never>
        Returns: {
          billing_cycle: string
          contract_notes: string
          due_day: number
          max_users: number
          monthly_fee: number
          plan_name: string
        }[]
      }
      fn_anos: {
        Args: Record<PropertyKey, never>
        Returns: {
          year: number
        }[]
      }
      fn_can_audit: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_can_manage: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_can_write: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_cancel_master_organization_request: {
        Args: { p_idempotency_key: string }
        Returns: Json
      }
      fn_create_appointment_bundle: {
        Args: {
          p_assigned_to?: string
          p_case_id: string
          p_notes?: string
          p_request_id: string
          p_scheduled_date: string
          p_scheduled_time?: string
        }
        Returns: string
      }
      fn_create_organization_bundle: {
        Args: {
          p_admin_payload: Json
          p_idempotency_key: string
          p_org_payload: Json
        }
        Returns: string
      }
      fn_create_service_case_bundle: {
        Args: {
          p_appointment_date?: string
          p_appointment_time?: string
          p_assigned_to?: string
          p_case_type: string
          p_citizen_id: string
          p_observation?: string
          p_origin?: string
          p_reception_id?: string
          p_reference_year_id?: string
          p_request_id: string
          p_result?: string
          p_result_detail?: string
          p_situation?: string
          p_visit_status?: string
        }
        Returns: string
      }
      fn_current_org: { Args: Record<PropertyKey, never>; Returns: string }
      fn_dashboard: { Args: { p_filters?: Json }; Returns: Json }
      fn_excluir_caso: {
        Args: { p_id: string; p_motivo?: string }
        Returns: undefined
      }
      fn_find_duplicates: {
        Args: { p_birth: string; p_cpf: string; p_full_name: string }
        Returns: {
          id: string
          kind: string
          label: string
        }[]
      }
      fn_gerar_notificacoes_pendencias: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fn_get_public_organization_branding: {
        Args: { p_slug: string }
        Returns: {
          acronym: string
          city: string
          logo_url: string
          organization_name: string
          slug: string
          state: string
        }[]
      }
      fn_has_role: {
        Args: { p_roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
      }
      fn_historico_cidadao: {
        Args: { p_citizen_id: string }
        Returns: {
          appointment_date: string | null
          appointment_time: string | null
          assigned_to: string | null
          case_type: Database["public"]["Enums"]["case_type"]
          citizen_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          id: string
          legacy_id: string | null
          observation: string | null
          organization_id: string
          origin: string
          protocol: string
          reception_id: string | null
          reference_year_id: string | null
          result: string | null
          result_detail: string | null
          situation: Database["public"]["Enums"]["situation"] | null
          updated_at: string
          updated_by: string | null
          updated_by_name: string | null
          visit_status: Database["public"]["Enums"]["visit_status"]
        }[]
        SetofOptions: {
          from: "*"
          to: "service_cases"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      fn_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_log_organization_backup_export: {
        Args: {
          p_file_name: string
          p_organization_id: string
          p_record_count: number
        }
        Returns: undefined
      }
      fn_master_metrics: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_users: number
          citizens: number
          organization_id: string
          organization_name: string
          service_cases: number
          slug: string
          status: string
          users: number
          visits_done: number
        }[]
      }
      fn_master_update_organization: {
        Args: {
          p_acronym: string
          p_billing_cycle: string
          p_city: string
          p_contract_notes: string
          p_due_day: number
          p_id: string
          p_max_users: number
          p_monthly_fee: number
          p_name: string
          p_organization_type: string
          p_plan_id: string
          p_plan_name: string
          p_state: string
        }
        Returns: string
      }
      fn_master_update_organization_modules: {
        Args: {
          p_id: string
          p_module_cecad_import: boolean
          p_module_field_gps: boolean
          p_module_igd_pbf: boolean
        }
        Returns: string
      }
      fn_master_update_organization_onboarding: {
        Args: { p_complete?: boolean; p_id: string; p_notes: string }
        Returns: string
      }
      fn_master_update_organization_status: {
        Args: { p_id: string; p_status: string }
        Returns: string
      }
      fn_provision_cad_user: {
        Args: {
          p_email: string
          p_full_name: string
          p_organization_id?: string
          p_phone: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: string
      }
      fn_relatorio_mensal: {
        Args: {
          p_case_type: Database["public"]["Enums"]["case_type"]
          p_year: number
        }
        Returns: {
          interviewer: string
          month: string
          total: number
        }[]
      }
      fn_restaurar_caso: { Args: { p_id: string }; Returns: undefined }
      fn_restore_citizen: { Args: { p_citizen_id: string }; Returns: undefined }
      fn_soft_delete_citizen: {
        Args: { p_citizen_id: string; p_reason: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "coordenador"
        | "recepcao"
        | "entrevistador"
        | "consulta"
        | "auditor"
        | "super_admin"
      appointment_status: "agendado" | "realizado" | "reagendado" | "cancelado"
      case_type: "inclusao" | "atualizacao"
      import_status: "processando" | "aguardando_revisao" | "concluida" | "erro"
      situation: "urgente" | "prioridade" | "normal" | "reagendado"
      visit_status:
        | "agendado"
        | "realizado"
        | "reagendado"
        | "pendente"
        | "nao_realizado"
        | "cancelado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "coordenador",
        "recepcao",
        "entrevistador",
        "consulta",
        "auditor",
        "super_admin",
      ],
      appointment_status: ["agendado", "realizado", "reagendado", "cancelado"],
      case_type: ["inclusao", "atualizacao"],
      import_status: ["processando", "aguardando_revisao", "concluida", "erro"],
      situation: ["urgente", "prioridade", "normal", "reagendado"],
      visit_status: [
        "agendado",
        "realizado",
        "reagendado",
        "pendente",
        "nao_realizado",
        "cancelado",
      ],
    },
  },
} as const
