import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { encryptToken } from '../_shared/crypto.ts'
const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' }
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:cors})
 if(req.method!=='POST'&&req.method!=='GET')return new Response('Method not allowed',{status:405})
 try{
  const body=req.method==='GET'?Object.fromEntries(new URL(req.url).searchParams.entries()):await req.json()
  const {code,state,waba_id,phone_number_id}=body
  if(!code||!state||!waba_id||!phone_number_id) return Response.json({error:'code, state, waba_id and phone_number_id are required'},{status:400,headers:cors})
  const base=Deno.env.get('SUPABASE_URL')!, service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin=createClient(base,service)
  const {data:oauth,error:stateError}=await admin.from('whatsapp_oauth_states').select('*').eq('state',state).gt('expires_at',new Date().toISOString()).maybeSingle()
  if(stateError||!oauth) return Response.json({error:'Invalid or expired signup state'},{status:400,headers:cors})
  const appId=Deno.env.get('META_APP_ID')!, appSecret=Deno.env.get('META_APP_SECRET')!, version=Deno.env.get('META_GRAPH_API_VERSION')||'v27.0'
  const redirectUri=Deno.env.get('WHATSAPP_OAUTH_CALLBACK_URL')||'https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/oauth-callback'
  const tokenUrl=new URL('https://graph.facebook.com/'+version+'/oauth/access_token')
  tokenUrl.searchParams.set('client_id',appId);tokenUrl.searchParams.set('client_secret',appSecret);tokenUrl.searchParams.set('code',code);tokenUrl.searchParams.set('redirect_uri',redirectUri)
  const tokenRes=await fetch(tokenUrl);const tokenData=await tokenRes.json()
  if(!tokenRes.ok||!tokenData.access_token) throw new Error(tokenData.error?.message||'Meta token exchange failed')
  const detailsUrl=new URL('https://graph.facebook.com/'+version+'/'+phone_number_id)
  detailsUrl.searchParams.set('fields','display_phone_number,verified_name');detailsUrl.searchParams.set('access_token',tokenData.access_token)
  const detailsRes=await fetch(detailsUrl);const details=await detailsRes.json()
  if(!detailsRes.ok) throw new Error(details.error?.message||'Could not retrieve WhatsApp phone details')
  const subscribe=await fetch('https://graph.facebook.com/'+version+'/'+waba_id+'/subscribed_apps',{method:'POST',headers:{Authorization:'Bearer '+tokenData.access_token}})
  const subscribeData=await subscribe.json()
  if(!subscribe.ok) throw new Error(subscribeData.error?.message||'Could not subscribe WABA to webhooks')
  const ciphertext=await encryptToken(tokenData.access_token)
  const {error:saveError}=await admin.from('whatsapp_connections').upsert({
   company_id:oauth.company_id,waba_id,phone_number_id,display_phone_number:details.display_phone_number||null,
   verified_name:details.verified_name||null,status:'connected',token_ciphertext:ciphertext,
   token_expires_at:tokenData.expires_in?new Date(Date.now()+tokenData.expires_in*1000).toISOString():null,connected_by:oauth.user_id,updated_at:new Date().toISOString()
  },{onConflict:'company_id'})
  if(saveError) throw saveError
  await admin.from('whatsapp_oauth_states').delete().eq('state',state)
  return Response.json({success:true,company_id:oauth.company_id,waba_id,phone_number_id,display_phone_number:details.display_phone_number||null,verified_name:details.verified_name||null,status:'connected'},{headers:cors})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Unexpected error'},{status:400,headers:cors})}
})
