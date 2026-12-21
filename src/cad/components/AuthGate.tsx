import type { ReactNode } from 'react';
import { Navigate, useLocation } from '@tanstack/react-router';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { Button, Card } from '@/cad/components/ui';
import { modoDemo } from '@/cad/lib/supabase';
import { MasterMfaGate } from '@/cad/features/auth/MasterMfaGate';
export function AuthGate({ children, manage = false, write = false, master = false }: { children: ReactNode; manage?: boolean | undefined; write?: boolean | undefined; master?: boolean | undefined }) {
 const { sessao, perfil, carregando, erroPerfil, sair, recarregarPerfil, canManage, canWrite, ehMaster } = useAuth();
 const location = useLocation();
 if (carregando) return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Carregando…</div>;
 if (!sessao) return <Navigate to="/login" replace />;
 if (!perfil || !perfil.active) return <main className="flex min-h-dvh items-center justify-center px-4"><Card className="max-w-md p-6"><h1 className="font-bold">Acesso pendente</h1><p className="mt-2 text-sm text-muted-foreground">{erroPerfil ?? 'Confirme seu e-mail e aguarde a autorização da administração do CAD.'}</p><div className="mt-4 flex gap-2"><Button onClick={() => void recarregarPerfil()}>Tentar novamente</Button><Button variant="outline" onClick={() => void sair()}>Sair</Button></div></Card></main>;
 if (!modoDemo && (
  (perfil.role === 'super_admin' && perfil.organization_id !== null)
  || (
    perfil.role !== 'super_admin'
    && (!perfil.organization_id || !perfil.organization || !['active','suspended'].includes(perfil.organization.status ?? ''))
  )
 )) {
  return <main className="flex min-h-dvh items-center justify-center px-4"><Card className="max-w-md p-6"><h1 className="font-bold">Organização indisponível</h1><p className="mt-2 text-sm text-muted-foreground">Seu perfil não está vinculado a uma organização ativa. Solicite a regularização ao suporte da plataforma.</p><div className="mt-4 flex gap-2"><Button onClick={() => void recarregarPerfil()}>Verificar novamente</Button><Button variant="outline" onClick={() => void sair()}>Sair</Button></div></Card></main>;
 }
 if (location.pathname.startsWith('/admin') && !ehMaster) return <Navigate to="/dashboard" replace />;
 if (ehMaster && !location.pathname.startsWith('/admin')) return <Navigate to="/admin" replace />;
 if (master && !ehMaster) return <Navigate to="/dashboard" replace />;
 if ((manage && !canManage) || (write && !canWrite)) return <Navigate to="/" replace />;
 if (master && ehMaster) return <MasterMfaGate>{children}</MasterMfaGate>;
 return children;
}
