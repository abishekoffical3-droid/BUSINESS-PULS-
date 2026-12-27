import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import ErpWorkspace from './ErpWorkspace'
import SalesWorkspace from './SalesWorkspace'
import { Building2, MessageCircle, Plug, LogOut, Plus, Send, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react'

type Company={id:string;name:string}
type Connection={id:string;company_id:string;waba_id:string;phone_number_id:string;display_phone_number:string|null;verified_name:string|null;status:string}
type Conversation={id:string;wa_id:string;customer_name:string|null;last_message:string|null;last_message_at:string|null}
declare global { interface Window { FB?: any; fbAsyncInit?: () => void } }

const productName=import.meta.env.VITE_PRODUCT_NAME||'Business Plus'
const brandName=import.meta.env.VITE_BRAND_NAME||'Business Plus Collaboration'
const graphVersion=import.meta.env.VITE_META_GRAPH_API_VERSION||'v27.0'

export default function App(){
 const [session,setSession]=useState<any>(null),[email,setEmail]=useState(''),[password,setPassword]=useState('')
 const [companies,setCompanies]=useState<Company[]>([]),[companyId,setCompanyId]=useState('')
 const [companyName,setCompanyName]=useState(''),[connection,setConnection]=useState<Connection|null>(null)
 const [conversations,setConversations]=useState<Conversation[]>([]),[activeConversation,setActiveConversation]=useState<Conversation|null>(null)
 const [messages,setMessages]=useState<any[]>([]),[draft,setDraft]=useState('')
 const [page,setPage]=useState<'overview'|'integrations'|'inbox'|'customers'|'products'|'warehouses'|'expenses'|'sales'>('overview')
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
 const ready=Boolean(supabase)
 const selectedCompany=useMemo(()=>companies.find(c=>c.id===companyId),[companies,companyId])

 useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[])
 useEffect(()=>{if(session)loadCompanies();else{setCompanies([]);setCompanyId('')}},[session])
 useEffect(()=>{if(companyId){loadConnection();loadConversations()}},[companyId])
 useEffect(()=>{if(activeConversation)loadMessages(activeConversation.id)},[activeConversation])
 useEffect(()=>{
  if(!session)return
  window.fbAsyncInit=()=>window.FB?.init({appId:import.meta.env.VITE_META_APP_ID,autoLogAppEvents:true,xfbml:true,version:graphVersion})
  const script=document.createElement('script');script.src='https://connect.facebook.net/en_US/sdk.js';script.async=true;script.defer=true;script.crossOrigin='anonymous'
  document.body.appendChild(script);return()=>{script.remove()}
 },[session])

 async function loadCompanies(){
  if(!supabase)return
  const {data,error}=await supabase.from('companies').select('id,name').order('created_at')
  if(error){setError(error.message);return}
  setCompanies(data||[]);if(data?.length&&!companyId)setCompanyId(data[0].id)
 }
 async function createCompany(e:FormEvent){
  e.preventDefault();if(!supabase||!session?.user)return
  setBusy(true);setError('')
  const {data,error}=await supabase.rpc('create_company',{company_name:companyName.trim()})
  if(error||!data?.[0]){setError(error?.message||'Company creation did not return a workspace.');setBusy(false);return}
  const created=data[0] as Company
  setCompanies(old=>[...old,created]);setCompanyId(created.id);setCompanyName('');setBusy(false)
 }
 async function loadConnection(){
  if(!supabase)return
  const {data}=await supabase.from('whatsapp_connections').select('id,company_id,waba_id,phone_number_id,display_phone_number,verified_name,status').eq('company_id',companyId).maybeSingle()
  setConnection(data)
 }
 async function loadConversations(){
  if(!supabase)return
  const {data,error}=await supabase.from('whatsapp_conversations').select('id,wa_id,customer_name,last_message,last_message_at').eq('company_id',companyId).order('last_message_at',{ascending:false})
  if(error)setError(error.message);else setConversations(data||[])
 }
 async function loadMessages(conversationId:string){
  if(!supabase)return
  const {data,error}=await supabase.from('whatsapp_messages').select('id,direction,body,status,created_at,message_type').eq('company_id',companyId).eq('conversation_id',conversationId).order('created_at')
  if(error)setError(error.message);else setMessages(data||[])
 }
 async function connectWhatsApp(){
  const client=supabase
  if(!client||!companyId)return
  if(!import.meta.env.VITE_META_APP_ID||!import.meta.env.VITE_META_EMBEDDED_SIGNUP_CONFIG_ID){setError('Set VITE_META_APP_ID and VITE_META_EMBEDDED_SIGNUP_CONFIG_ID in frontend environment first.');return}
  if(!window.FB){setError('Facebook SDK is still loading. Please try again.');return}
  setBusy(true);setError('');setNotice('')
  const {data:start,error:startError}=await client.functions.invoke('whatsapp-oauth-start',{body:{company_id:companyId}})
  if(startError||!start?.state){setError(startError?.message||'Could not start secure signup.');setBusy(false);return}
  let sessionInfo:any=null,authCode:string|null=null,finished=false
  const finish=async()=>{
   if(finished||!sessionInfo||!authCode)return
   finished=true
   const {error:saveError}=await client.functions.invoke('oauth-callback',{body:{code:authCode,state:start.state,waba_id:sessionInfo.waba_id,phone_number_id:sessionInfo.phone_number_id}})
   setBusy(false)
   if(saveError)setError(saveError.message);else{setNotice('WhatsApp connected successfully.');loadConnection()}
   window.removeEventListener('message',onMessage)
  }
  const onMessage=(event:MessageEvent)=>{
   if(!['https://www.facebook.com','https://web.facebook.com'].includes(event.origin))return
   try{const data=typeof event.data==='string'?JSON.parse(event.data):event.data;if(data?.type==='WA_EMBEDDED_SIGNUP'){if(data.event==='CANCEL'){window.removeEventListener('message',onMessage);setBusy(false);setNotice('WhatsApp signup was cancelled.');return}if(data.event==='ERROR'){window.removeEventListener('message',onMessage);setBusy(false);setError(data.data?.error_message||'Meta reported an Embedded Signup error.');return}sessionInfo=data.data||{};finish()}}catch{}
  }
  window.addEventListener('message',onMessage)
  window.FB.login((response:any)=>{
   authCode=response?.authResponse?.code||null
   if(!authCode){window.removeEventListener('message',onMessage);setBusy(false);setNotice('WhatsApp signup was cancelled or did not return an authorization code.');return}
   finish()
  },{config_id:import.meta.env.VITE_META_EMBEDDED_SIGNUP_CONFIG_ID,response_type:'code',override_default_response_type:true,extras:{}})
 }
 async function disconnect(){
  if(!supabase||!confirm('Disconnect this company WhatsApp account?'))return
  setBusy(true);const {error}=await supabase.functions.invoke('whatsapp-disconnect',{body:{company_id:companyId}})
  if(error)setError(error.message);else{await loadConnection();setNotice('WhatsApp disconnected.')}
  setBusy(false)
 }
 async function sendMessage(e:FormEvent){
  e.preventDefault();if(!supabase||!activeConversation||!draft.trim())return
  setBusy(true);setError('')
  const {error}=await supabase.functions.invoke('send-whatsapp-message',{body:{company_id:companyId,to:activeConversation.wa_id,text:draft}})
  if(error)setError(error.message);else{setDraft('');await loadMessages(activeConversation.id);await loadConversations()}
  setBusy(false)
 }
 async function signIn(e:FormEvent,signup=false){
  e.preventDefault();if(!supabase)return
  setBusy(true);setError('')
  const result=signup?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password})
  if(result.error)setError(result.error.message)
  else if(signup&&!result.data.session)setNotice('Check your email to confirm your account.')
  setBusy(false)
 }
 async function signOut(){await supabase?.auth.signOut();setSession(null)}

 if(!ready)return <main className="center"><section className="auth-card"><h1>{productName}</h1><p>Supabase configuration is missing.</p><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your deployment environment.</p></section></main>
 if(!session)return <main className="center"><form className="auth-card" onSubmit={e=>signIn(e)}><div className="brand-mark"><Building2/></div><h1>{productName}</h1><p>Sign in to your business workspace</p><label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required minLength={6} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary full" disabled={busy}>{busy?'Please wait':'Sign in'}</button><button type="button" className="text-button" disabled={busy} onClick={async()=>{if(!supabase)return;const cleanEmail=email.trim();if(!cleanEmail){setError('Please enter your email address first.');setNotice('');return}if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(cleanEmail)){setError('Please enter a valid email address.');setNotice('');return}if(password.length<6){setError('Password must be at least 6 characters.');setNotice('');return}setBusy(true);setError('');setNotice('');const {error}=await supabase.auth.signUp({email:cleanEmail,password});setBusy(false);if(error)setError(error.message);else setNotice('Account request sent. Check your email to confirm your account.')}}>Create account</button>{error&&<p className="error">{error}</p>}{notice&&<p className="success">{notice}</p>}</form></main>

 return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark small"><Building2 size={18}/></span><strong>{productName}</strong></div><div className="company-picker"><small>WORKSPACE</small><select value={companyId} onChange={e=>setCompanyId(e.target.value)}><option value="">Select company</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div><nav><button className={page==='overview'?'active':''} onClick={()=>setPage('overview')}><Building2 size={18}/> Overview</button><button className={page==='integrations'?'active':''} onClick={()=>setPage('integrations')}><Plug size={18}/> Integrations</button><button className={page==='inbox'?'active':''} onClick={()=>setPage('inbox')}><MessageCircle size={18}/> WhatsApp Inbox</button><button className={page==='customers'?'active':''} onClick={()=>setPage('customers')}><Building2 size={18}/> Customers</button><button className={page==='products'?'active':''} onClick={()=>setPage('products')}><Plug size={18}/> Products</button><button className={page==='warehouses'?'active':''} onClick={()=>setPage('warehouses')}><Building2 size={18}/> Warehouses</button><button className={page==='expenses'?'active':''} onClick={()=>setPage('expenses')}><Plus size={18}/> Expenses</button><button className={page==='sales'?'active':''} onClick={()=>setPage('sales')}><Plus size={18}/> Sales / POS</button></nav><div className="sidebar-bottom"><span>{session.user.email}</span><button onClick={signOut}><LogOut size={17}/> Sign out</button></div></aside>
 <main className="main"><header className="topbar"><div><small>BUSINESS WORKSPACE</small><h2>{selectedCompany?.name||'Your workspace'}</h2></div><span className="status-pill"><span/> Secure workspace</span></header>
 {error&&<div className="alert error"><AlertCircle size={17}/>{error}<button onClick={()=>setError('')}>×</button></div>}{notice&&<div className="alert success"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')}>×</button></div>}
 {!companyId?<section className="panel empty"><div className="icon-tile"><Building2/></div><h2>Create your first company</h2><p>Each company has its own WhatsApp account, conversations and data.</p><form className="inline-form" onSubmit={createCompany}><input required placeholder="Company name" value={companyName} onChange={e=>setCompanyName(e.target.value)}/><button className="primary" disabled={busy}><Plus size={17}/> Create company</button></form></section>:<>
 {page==='overview'&&<><section className="welcome"><div><span className="eyebrow">BUSINESS PLUS</span><h1>Manage your business, <em>together.</em></h1><p>Connect your company tools and manage customer conversations in one secure workspace.</p></div><div className="welcome-art"><Building2 size={74}/></div></section><div className="stats-grid"><article className="panel stat"><span>WhatsApp connection</span><strong>{connection?.status==='connected'?'Connected':'Not connected'}</strong><small>{connection?.display_phone_number||'Connect your business number'}</small></article><article className="panel stat"><span>Conversations</span><strong>{conversations.length}</strong><small>For this company</small></article><article className="panel stat"><span>Workspace</span><strong>Active</strong><small>Company data isolated</small></article></div><section className="panel"><div className="section-head"><div><h3>Get started</h3><p>Set up your company communication channel.</p></div></div><button className="primary" onClick={()=>setPage('integrations')}><Plug size={17}/> Set up WhatsApp</button></section></>}
 {page==='integrations'&&<section className="panel"><div className="section-head"><div><span className="eyebrow">COMPANY SETTINGS</span><h1>Integrations</h1><p>Connect services owned by this company.</p></div></div><article className="integration-card"><div className="integration-icon"><MessageCircle/></div><div className="integration-copy"><h3>WhatsApp Business Platform</h3><p>Connect this company's own WhatsApp Business Account to receive and reply to customer messages.</p>{connection&&<div className="connection-details"><span className="connected"><CheckCircle2 size={15}/> {connection.status}</span><div><small>Display number</small><strong>{connection.display_phone_number||'Not provided'}</strong></div><div><small>WABA ID</small><strong>{connection.waba_id}</strong></div><div><small>Phone Number ID</small><strong>{connection.phone_number_id}</strong></div></div>}</div><div className="integration-actions">{connection?.status==='connected'?<button className="danger-outline" onClick={disconnect} disabled={busy}>Disconnect</button>:<button className="primary" onClick={connectWhatsApp} disabled={busy}><Plug size={16}/>{busy?'Connecting…':'Connect WhatsApp'}</button>}</div></article><p className="hint">Meta App ID and Embedded Signup Configuration ID must be configured in the frontend environment. Tokens are exchanged and encrypted on the server; they are never sent to the browser.</p></section>}
 {page==='inbox'&&<section className="panel inbox-panel"><div className="section-head"><div><span className="eyebrow">CUSTOMER MESSAGING</span><h1>WhatsApp Inbox</h1><p>Messages for {selectedCompany?.name}.</p></div><button className="icon-button" onClick={()=>{loadConversations();if(activeConversation)loadMessages(activeConversation.id)}}><RefreshCw size={17}/></button></div>{!connection?<p className="empty-note">Connect WhatsApp in Integrations to start receiving messages.</p>:<div className="inbox"><div className="conversation-list">{conversations.map(c=><button key={c.id} className={activeConversation?.id===c.id?'conversation active':''} onClick={()=>setActiveConversation(c)}><strong>{c.customer_name||c.wa_id}</strong><small>{c.last_message||'No messages yet'}</small></button>)}{!conversations.length&&<p className="empty-note">No conversations yet.</p>}</div><div className="chat-area">{activeConversation?<><div className="chat-head"><strong>{activeConversation.customer_name||activeConversation.wa_id}</strong><small>{activeConversation.wa_id}</small></div><div className="messages">{messages.map(m=><div key={m.id} className={'message '+m.direction}><p>{m.body||'['+m.message_type+']'}</p><small>{new Date(m.created_at).toLocaleString()} · {m.status}</small></div>)}</div><form className="composer" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message…" /><button className="primary" disabled={busy||!draft.trim()}><Send size={16}/></button></form></>:<div className="chat-placeholder"><MessageCircle size={36}/><p>Select a conversation</p></div>}</div></div>}</section>}{page==='customers'&&<ErpWorkspace companyId={companyId} module="customers"/>}{page==='products'&&<ErpWorkspace companyId={companyId} module="products"/>}{page==='warehouses'&&<ErpWorkspace companyId={companyId} module="warehouses"/>}{page==='expenses'&&<ErpWorkspace companyId={companyId} module="expenses"/>}{page==='sales'&&<SalesWorkspace companyId={companyId}/ >}
 </>}
 <footer>{brandName} · <a href="https://akdev.is-a.dev/privacy-policy">Privacy</a> · <a href="https://akdev.is-a.dev/terms">Terms</a></footer></main></div>
}
