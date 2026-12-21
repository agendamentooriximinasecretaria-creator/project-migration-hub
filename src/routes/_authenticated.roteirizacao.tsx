import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
import { ModuleLandingPage } from '@/cad/features/modules/ModuleLandingPage';
export const Route=createFileRoute('/_authenticated/roteirizacao')({ssr:false,component:()=> <AuthGate><ModuleAccessGate module="module_field_gps" label="Roteirização e GPS em campo"><ModuleLandingPage title="Roteirização e GPS em campo" description="Planejamento de rotas e apoio geográfico às equipes em campo."/></ModuleAccessGate></AuthGate>});
