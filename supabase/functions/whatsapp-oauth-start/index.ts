import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
const cors = (origin: string | null) => {
  const allowed = new Set(['https://akdev.is-a.dev', 'https://localhost', 'http://localhost', 'capacitor://localhost']);
  return {
    'Access-Control-Allow-Origin': origin && allowed.has(origin) ? origin : 'https://akdev.is-a.dev',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
};
Deno.serve(async req => {
  const headers = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok',{headers})
  if (req.method !== 'POST') return Response.json({error:'Method not allowed'},{status:405,headers:cors})
  try {
    const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const auth=req.headers.get('Authorization')
    if (!auth) return Response.json({error:'Authentication required'},{status:401,headers:cors})
    const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}})
    const {data:{user}}=await userClient.auth.getUser()
    if (!user) return Response.json({error:'Invalid session'},{status:401,headers:cors})
    const {company_id}=await req.json()
    const {data:member}=await userClient.from('company_members').select('role').eq('company_id',company_id).eq('user_id',user.id).maybeSingle()
    if (!member || !['owner','admin'].includes(member.role)) return Response.json({error:'Company owner or admin access required'},{status:403,headers:cors})
    const state=crypto.randomUUID()+'.'+crypto.randomUUID()
    const admin=createClient(url,service)
    const {error}=await admin.from('whatsapp_oauth_states').insert({state,company_id,user_id:user.id,expires_at:new Date(Date.now()+10*60*1000).toISOString()})
    if(error) throw error
    return Response.json({state,redirect_uri:Deno.env.get('WHATSAPP_OAUTH_CALLBACK_URL') ?? 'https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/oauth-callback'},{headers})
  } catch(e) { return Response.json({error:e instanceof Error?e.message:'Unexpected error'},{status:400,headers:cors}) }
})
