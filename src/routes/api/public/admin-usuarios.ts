import { createFileRoute } from '@tanstack/react-router';
import { createClient } from '@supabase/supabase-js';
import { cadUserSchema } from '@/lib/cad-user-schema';
import { cadUsersClient } from '@/lib/cad-users-database';
import type { Database } from '@/integrations/supabase/types';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
export const Route=createFileRoute('/api/public/admin-usuarios')({server:{handlers:{
 OPTIONS:()=>new Response(null,{status:204,headers:cors}),
 POST:async({request})=>{
  const token=(request.headers.get('Authorization')??'').replace(/^Bearer\s+/i,'');
  if(!token || token.split('.').length!==3) return Response.json({error:'Sessão inválida.'},{status:401,headers:cors});
  const url=process.env['SUPABASE_URL'];const key=process.env['SUPABASE_PUBLISHABLE_KEY'];
  if(!url||!key) return Response.json({error:'Serviço indisponível.'},{status:503,headers:cors});
  const caller=createClient<Database>(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error}=await caller.auth.getUser(token);
  if(error||!user.user) return Response.json({error:'Sessão inválida.'},{status:401,headers:cors});
  const {data:allowed}=await cadUsersClient(caller).rpc('fn_is_admin');
  if(!allowed) return Response.json({error:'Somente Administrador pode criar usuários.'},{status:403,headers:cors});
  let data;try { data=cadUserSchema.safeParse(await request.json()); }catch {return Response.json({error:'Dados inválidos.'},{status:400,headers:cors});}
  if(!data.success) return Response.json({error:'Dados inválidos.'},{status:400,headers:cors});
  try {const {createAuthorizedCadUser}=await import('@/lib/cad-users.server');return Response.json(await createAuthorizedCadUser(data.data,caller),{headers:cors});}
  catch {return Response.json({error:'Não foi possível criar o usuário. Confira os dados.'},{status:400,headers:cors});}
 }
}}});
