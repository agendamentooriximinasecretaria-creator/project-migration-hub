import { supabase } from '@/integrations/supabase/client';
import { redirect } from '@tanstack/react-router';
import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/_authenticated')({ ssr: false, beforeLoad: async () => { const {data} = await supabase.auth.getUser(); if (!data.user) throw redirect({to:'/login'}); }, component: () => <AuthGate><AppShell /></AuthGate> });
