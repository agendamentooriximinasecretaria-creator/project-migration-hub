import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button, Input, Card, Label } from '@/cad/components/ui';
export const Route = createFileRoute('/reset-password')({ ssr: false, head: () => ({ meta: [{title:'Definir senha · CAD Visita'},{name:'description',content:'Defina sua nova senha de acesso ao CAD Visita.'},{property:'og:title',content:'Definir senha · CAD Visita'},{property:'og:description',content:'Defina sua nova senha de acesso.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}] }), component: ResetPassword });
function ResetPassword() {
 const [password,setPassword]=useState(''); const [valid,setValid]=useState(false); const [message,setMessage]=useState('');
 useEffect(() => {
  const recovery = window.location.hash.includes('type=recovery') || window.location.hash.includes('type=signup');
  const { data } = supabase.auth.onAuthStateChange((event,session) => { if ((event==='PASSWORD_RECOVERY' || event==='SIGNED_IN') && session) setValid(true); });
  void supabase.auth.getSession().then(({data}) => { if (recovery && data.session) setValid(true); });
  return () => data.subscription.unsubscribe();
 },[]);
 return <main className="flex min-h-dvh items-center justify-center px-4"><Card className="w-full max-w-md p-6"><h1 className="text-xl font-bold">Definir nova senha</h1><p className="mt-2 text-sm text-muted-foreground">Abra o link enviado ao seu e-mail para verificar sua identidade.</p><form className="mt-5 space-y-4" onSubmit={async e => { e.preventDefault(); const {error}=await supabase.auth.updateUser({password}); setMessage(error?'Não foi possível definir a senha. Solicite um novo link.':'Senha definida. Você já pode entrar com sua nova senha.'); if (!error) await supabase.auth.signOut(); }}><Label htmlFor="new-password">Nova senha</Label><Input id="new-password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required value={password} onChange={e=>setPassword(e.target.value)}/><p className="text-xs text-muted-foreground">Use pelo menos 12 caracteres. Não reutilize senhas de outros serviços.</p><Button disabled={!valid} type="submit">Salvar senha</Button></form>{message && <p role="status" className="mt-4 text-sm">{message}</p>}<a href="/login" className="mt-4 block text-sm text-brand-700 underline">Voltar para entrar</a></Card></main>;
}
