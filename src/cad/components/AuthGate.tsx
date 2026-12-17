import type { ReactNode } from 'react';
import { Navigate } from '@tanstack/react-router';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { Button, Card } from '@/cad/components/ui';
export function AuthGate({ children, manage = false, write = false }: { children: ReactNode; manage?: boolean | undefined; write?: boolean  | undefined}) {
 const { sessao, perfil, carregando, erroPerfil, sair, recarregarPerfil, canManage, canWrite } = useAuth();
 if (carregando) return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Carregando…</div>;
 if (!sessao) return <Navigate to="/login" replace />;
 if (!perfil || !perfil.active) return <main className="flex min-h-dvh items-center justify-center px-4"><Card className="max-w-md p-6"><h1 className="font-bold">Acesso pendente</h1><p className="mt-2 text-sm text-muted-foreground">{erroPerfil ?? 'Confirme seu e-mail e aguarde a autorização da administração do CAD.'}</p><div className="mt-4 flex gap-2"><Button onClick={() => void recarregarPerfil()}>Tentar novamente</Button><Button variant="outline" onClick={() => void sair()}>Sair</Button></div></Card></main>;
 if ((manage && !canManage) || (write && !canWrite)) return <Navigate to="/" replace />;
 return children;
}
