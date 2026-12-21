import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
const encoder=new TextEncoder()
async function validSignature(raw:string,signature:string,secret:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const signed=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(raw)))
 const expected='sha256='+Array.from(signed).map(b=>b.toString(16).padStart(2,'0')).join('')
 if(signature.length!==expected.length)return false
 let diff=0;for(let i=0;i<signature.length;i++)diff|=signature.charCodeAt(i)^expected.charCodeAt(i)
 return diff===0
}
Deno.serve(async req=>{
 const verify=Deno.env.get('META_WEBHOOK_VERIFY_TOKEN')!
 if(req.method==='GET'){
  const u=new URL(req.url)
  if(u.searchParams.get('hub.mode')==='subscribe'&&u.searchParams.get('hub.verify_token')===verify){
   return new Response(u.searchParams.get('hub.challenge')||'',{status:200,headers:{'Content-Type':'text/plain'}})
  }
  return new Response('Forbidden',{status:403})
 }
 if(req.method!=='POST')return new Response('Method not allowed',{status:405})
 const raw=await req.text()
 const signature=req.headers.get('x-hub-signature-256')||''
 if(!signature||!await validSignature(raw,signature,Deno.env.get('META_APP_SECRET')||''))return new Response('Invalid signature',{status:401})
 try{
  const payload=JSON.parse(raw)
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  for(const entry of payload.entry||[]){
   const waba=String(entry.id||'')
   for(const change of entry.changes||[]){
    if(change.field!=='messages')continue
    const value=change.value||{}
    const phoneId=String(value.metadata?.phone_number_id||'')
    if(!phoneId)continue
    const {data:connection}=await admin.from('whatsapp_connections').select('id,company_id,waba_id').eq('phone_number_id',phoneId).eq('status','connected').maybeSingle()
    if(!connection||connection.waba_id!==waba)continue
    for(const status of value.statuses||[]){
     await admin.from('whatsapp_messages').update({status:status.status||'updated',provider_timestamp:status.timestamp?new Date(Number(status.timestamp)*1000).toISOString():null,raw_payload:status}).eq('company_id',connection.company_id).eq('provider_message_id',status.id)
    }
    for(const message of value.messages||[]){
     const from=String(message.from||'')
     const contact=(value.contacts||[]).find((c:any)=>c.wa_id===from)
     const body=message.text?.body||message.button?.text||message.interactive?.button_reply?.title||message.interactive?.list_reply?.title||null
     const stamp=message.timestamp?new Date(Number(message.timestamp)*1000).toISOString():new Date().toISOString()
     const {data:conversation,error:convError}=await admin.from('whatsapp_conversations').upsert({
      company_id:connection.company_id,connection_id:connection.id,wa_id:from,customer_name:contact?.profile?.name||null,
      last_message:body||('['+(message.type||'message')+']'),last_message_at:stamp,last_customer_message_at:stamp,updated_at:new Date().toISOString()
     },{onConflict:'company_id,wa_id'}).select('id').single()
     if(convError||!conversation)continue
     await admin.from('whatsapp_messages').upsert({
      company_id:connection.company_id,conversation_id:conversation.id,provider_message_id:message.id,
      direction:'inbound',from_number:from,to_number:phoneId,message_type:message.type||'unknown',
      body,status:'received',provider_timestamp:stamp,raw_payload:message
     },{onConflict:'provider_message_id',ignoreDuplicates:true})
    }
   }
  }
  return new Response('EVENT_RECEIVED',{status:200})
 }catch(error){console.error('Webhook processing error',error);return new Response('Temporary webhook processing failure',{status:500})}
})
