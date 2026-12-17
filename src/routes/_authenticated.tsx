import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/_authenticated')({ ssr: false, component: () => <AuthGate><AppShell /></AuthGate> });
