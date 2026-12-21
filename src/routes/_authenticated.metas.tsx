import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
import { ModuleLandingPage } from '@/cad/features/modules/ModuleLandingPage';
export const Route=createFileRoute('/_authenticated/metas')({ssr:false,component:()=> <AuthGate><ModuleAccessGate module="module_igd_pbf" label="Painel IGD-PBF"><ModuleLandingPage title="Painel IGD-PBF" description="Metas, indicadores e monitoramento do IGD-PBF."/></ModuleAccessGate></AuthGate>});
