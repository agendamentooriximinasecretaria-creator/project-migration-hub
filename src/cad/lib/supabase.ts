import { supabase as cloudClient } from '@/integrations/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
export const modoDemo = false;
export const supabaseConfigurado = true;
export const supabase: SupabaseClient = cloudClient;
export function exigirSupabase(): SupabaseClient { return supabase; }
