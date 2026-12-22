import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { decryptToken } from './_shared/crypto.ts'
const cors = (origin: string | null) => {
  const allowed = new Set(['https://akdev.is-a.dev', 'https://localhost', 'http://localhost', 'capacitor://localhost']);
  return {
    'Access-Control-Allow-Origin': origin && allowed.has(origin) ? origin : 'https://akdev.is-a.dev',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
};
Deno.serve(async req=>{
 const headers=cors(req.headers.get('origin'));
 if(req.method==='OPTIONS')return new Response('ok',{headers})
 if(req.method!=='POST')return Response.json({error:'Method not allowed'},{status:405,headers:cors})
 try{
  const auth=req.headers.get('Authorization');if(!auth)return Response.json({error:'Authentication required'},{status:401,headers:cors})
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}})
  const {data:{user}}=await userClient.auth.getUser();if(!user)return Response.json({error:'Invalid session'},{status:401,headers:cors})
  const {company_id}=await req.json()
  const {data:member}=await userClient.from('company_members').select('role').eq('company_id',company_id).eq('user_id',user.id).maybeSingle()
  if(!member||!['owner','admin'].includes(member.role))return Response.json({error:'Company admin access required'},{status:403,headers:cors})
  const admin=createClient(url,service)
  const {data:connection}=await admin.from('whatsapp_connections').select('id,waba_id,token_ciphertext').eq('company_id',company_id).maybeSingle()
  if(connection?.token_ciphertext){
   try{const token=await decryptToken(connection.token_ciphertext);const version=Deno.env.get('META_GRAPH_API_VERSION')||'v27.0';await fetch('https://graph.facebook.com/'+version+'/'+connection.waba_id+'/subscribed_apps',{method:'DELETE',headers:{Authorization:'Bearer '+token}})}catch(error){console.warn('Meta app unsubscribe failed during local disconnect',error)}
  }
  const {error}=await admin.from('whatsapp_connections').update({status:'disconnected',token_ciphertext:'',token_expires_at:null,updated_at:new Date().toISOString()}).eq('company_id',company_id)
  if(error)throw error
  return Response.json({success:true},{headers})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Unexpected error'},{status:400,headers:cors})}
})
