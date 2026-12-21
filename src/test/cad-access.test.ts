import { describe, it, expect, vi } from 'vitest';
import { accessForRole } from '@/lib/cad-access';
import { destination } from '@/lib/cad-navigation';
import { isOfflineAllowed } from '@/lib/cad-pwa';
describe('preserved CAD access boundaries',()=>{
 it.each(['admin','coordenador'] as const)('%s can manage cases',role=>expect(accessForRole(role).canManage).toBe(true));
 it.each(['recepcao','entrevistador'] as const)('%s can write but cannot manage',role=>expect(accessForRole(role)).toMatchObject({canWrite:true,canManage:false,isAdmin:false}));
 it.each(['consulta','auditor'] as const)('%s cannot write',role=>expect(accessForRole(role).canWrite).toBe(false));
 it('only admin or auditor can audit',()=>{expect(accessForRole('auditor').canAudit).toBe(true);expect(accessForRole('coordenador').canAudit).toBe(false);});
 it('inactive administrators have no privileges',()=>expect(accessForRole('admin',false)).toEqual({canWrite:false,canManage:false,isAdmin:false,canAudit:false}));
 it('signed-out visitors have no privileges',()=>expect(accessForRole(null)).toEqual({canWrite:false,canManage:false,isAdmin:false,canAudit:false}));
});
describe('migration navigation and offline guards',()=>{
 it('preserves case identity in edit navigation',()=>expect(destination('/casos/record-123/editar')).toEqual({to:'/casos/$id/editar',params:{id:'record-123'},search:{}}));
 it('preserves new-case type without treating novo as an ID',()=>expect(destination('/casos/novo?tipo=atualizacao')).toEqual({to:'/casos/novo',search:{tipo:'atualizacao'}}));
 it('never registers an offline worker in preview',()=>expect(isOfflineAllowed('id-preview--example.lovable.app',true,false,'')).toBe(false));
 it('keeps published domains eligible',()=>expect(isOfflineAllowed('cad.example.org',true,false,'')).toBe(true));
 it('honors offline kill switch',()=>expect(isOfflineAllowed('cad.example.org',true,false,'?sw=off')).toBe(false));
});

vi.mock('@/cad/lib/supabase',()=>({modoDemo:false,exigirSupabase:()=>fakeClient,supabase:null}));
describe('preserved citizen identity on case editing',()=>{
 it('reuses the original citizen when no CPF is supplied',async()=>{
  const {updateCase}=await import('@/cad/features/api');
  await updateCase('case-id',{case_type:'inclusao',full_name:'Citizen Without CPF',visit_status:'agendado',cpf:'',nis:'',birth_date:'',mobile:'',phone:'',street_type:'',street:'',number:'',complement:'',neighborhood:'',appointment_date:'',appointment_time:'',situation:'',observation:'',result:'',result_detail:'',assigned_to:'',reception_id:''});
  expect(citizenWrites).toEqual(['update']);
 });
});
let paging = false; let pageRead = 0;
const citizenWrites:string[]=[];
const fakeClient={auth:{getUser:async()=>({data:{user:{id:'user-id'}}})},rpc:async(fn:string)=>({data:fn==='fn_current_org'?'org-id':null,error:null}),from:(table:string)=>{
 const chain:any={select:()=>chain,eq:()=>chain,in:()=>chain,order:()=>chain,limit:()=>chain,range:()=>chain,is:()=>chain,maybeSingle:async()=>({data:table==='citizens'?{id:'original-citizen'}:null}),single:async()=>({data:table==='profiles'?{organization_id:'org-id'}:{id:'case-id',citizen_id:'original-citizen',appointment_date:null,appointment_time:null,assigned_to:null,visit_status:'agendado',result:null}}),update:()=>{if(table==='citizens')citizenWrites.push('update');return chain},insert:()=>{if(table==='citizens')citizenWrites.push('insert');return chain},then:(resolve:any)=>resolve(paging && table==='service_cases' ? {data:pageRead++ === 0 ? [{id:'a',citizen_id:'citizen'},{id:'b',citizen_id:'citizen'}] : [{id:'c',citizen_id:'citizen'}],count:3,error:null} : {data:[],error:null})};return chain}};

describe('complete paginated case reads',()=>{
 it('continues after a successful short response until all requested rows arrive',async()=>{
  paging=true; pageRead=0;
  try { const {listCases}=await import('@/cad/features/api'); const result=await listCases({page_size:3}); expect(result.items.map(item=>item.id)).toEqual(['a','b','c']); expect(pageRead).toBe(2); }
  finally { paging=false; }
 });
});
