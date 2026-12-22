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
  const {company_id,to,text:body}=await req.json()
  if(!company_id||!/^\d{7,15}$/.test(String(to))||!String(body||'').trim())return Response.json({error:'company_id, valid recipient number and text are required'},{status:400,headers:cors})
  const {data:member}=await userClient.from('company_members').select('company_id').eq('company_id',company_id).eq('user_id',user.id).maybeSingle()
  if(!member)return Response.json({error:'Company access denied'},{status:403,headers:cors})
  const admin=createClient(url,service)
  const {data:connection}=await admin.from('whatsapp_connections').select('*').eq('company_id',company_id).maybeSingle()
  if(!connection||connection.status!=='connected')return Response.json({error:'WhatsApp is not connected'},{status:409,headers:cors})
  const {data:conversation}=await admin.from('whatsapp_conversations').select('id,last_customer_message_at').eq('company_id',company_id).eq('wa_id',String(to)).maybeSingle()
  if(!conversation?.last_customer_message_at||Date.now()-new Date(conversation.last_customer_message_at).getTime()>24*60*60*1000)
   return Response.json({error:'24-hour customer service window is closed. Send an approved message template instead.'},{status:422,headers:cors})
  if(connection.token_expires_at&&new Date(connection.token_expires_at).getTime()<Date.now()){
   await admin.from('whatsapp_connections').update({status:'reauthorization_required'}).eq('id',connection.id)
   return Response.json({error:'WhatsApp access token expired. Reconnect the account.'},{status:401,headers:cors})
  }
  const token=await decryptToken(connection.token_ciphertext),version=Deno.env.get('META_GRAPH_API_VERSION')||'v27.0'
  const response=await fetch('https://graph.facebook.com/'+version+'/'+connection.phone_number_id+'/messages',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to:String(to),type:'text',text:{preview_url:false,body:String(body).trim()}})
  })
  const result=await response.json()
  if(!response.ok){
   if(result.error?.code===131047)return Response.json({error:'The 24-hour customer service window has closed. Send an approved WhatsApp template to reopen the conversation.'},{status:422,headers:cors})
   const msg=result.error?.message||'WhatsApp send failed'
   if(result.error?.code===190)await admin.from('whatsapp_connections').update({status:'reauthorization_required'}).eq('id',connection.id)
   return Response.json({error:msg,meta_error_code:result.error?.code||null},{status:response.status,headers:cors})
  }
  const providerId=result.messages?.[0]?.id
  await admin.from('whatsapp_messages').insert({company_id,conversation_id:conversation.id,provider_message_id:providerId,direction:'outbound',from_number:connection.phone_number_id,to_number:String(to),message_type:'text',body:String(body).trim(),status:'sent',provider_timestamp:new Date().toISOString()})
  await admin.from('whatsapp_conversations').update({last_message:String(body).trim(),last_message_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',conversation.id)
  return Response.json({success:true,message_id:providerId},{headers})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Unexpected error'},{status:400,headers:cors})}
})
