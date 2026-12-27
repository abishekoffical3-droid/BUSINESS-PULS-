import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Plus, RefreshCw, Search, Pencil, Trash2, X, Save } from 'lucide-react'

type ModuleKey = 'customers' | 'products' | 'warehouses' | 'expenses'
type Field = { key: string; label: string; type?: 'text' | 'email' | 'tel' | 'number' | 'date' | 'textarea' | 'select'; required?: boolean; options?: string[]; placeholder?: string }
type ModuleConfig = { title: string; description: string; table: ModuleKey; fields: Field[]; columns: string[]; labels: Record<string,string> }

const configs: Record<ModuleKey, ModuleConfig> = {
 customers: { title: 'Customers', description: 'Manage customer contacts and account notes.', table: 'customers', fields: [
  {key:'customer_code',label:'Customer code'}, {key:'name',label:'Customer name',required:true}, {key:'email',label:'Email',type:'email'}, {key:'phone',label:'Phone',type:'tel'}, {key:'billing_address',label:'Billing address'}, {key:'notes',label:'Notes',type:'textarea'}
 ], columns:['customer_code','name','email','phone'], labels:{customer_code:'Code',name:'Customer',email:'Email',phone:'Phone'} },
 products: { title: 'Products & Services', description: 'Maintain your catalog, SKU, pricing and tax rates.', table: 'products', fields: [
  {key:'sku',label:'SKU'}, {key:'barcode',label:'Barcode'}, {key:'name',label:'Product name',required:true}, {key:'category',label:'Category'}, {key:'unit',label:'Unit',required:true,placeholder:'pcs'}, {key:'purchase_price',label:'Purchase price',type:'number',required:true}, {key:'sale_price',label:'Sale price',type:'number',required:true}, {key:'tax_rate',label:'Tax rate (%)',type:'number'}, {key:'description',label:'Description',type:'textarea'}
 ], columns:['sku','name','category','sale_price'], labels:{sku:'SKU',name:'Product',category:'Category',sale_price:'Sale price'} },
 warehouses: { title: 'Warehouses', description: 'Create and manage stock locations for this company.', table: 'warehouses', fields: [
  {key:'name',label:'Warehouse name',required:true}, {key:'location',label:'Location'}
 ], columns:['name','location'], labels:{name:'Warehouse',location:'Location'} },
 expenses: { title: 'Expenses', description: 'Record operating expenses with date and payment method.', table: 'expenses', fields: [
  {key:'category',label:'Category',required:true}, {key:'description',label:'Description',required:true}, {key:'amount',label:'Amount',type:'number',required:true}, {key:'currency',label:'Currency',required:true,placeholder:'NPR'}, {key:'vendor',label:'Vendor'}, {key:'payment_method',label:'Payment method',type:'select',options:['cash','card','bank_transfer','wallet','online','other']}, {key:'expense_date',label:'Expense date',type:'date',required:true}, {key:'notes',label:'Notes',type:'textarea'}
 ], columns:['expense_date','category','description','vendor','amount','currency'], labels:{expense_date:'Date',category:'Category',description:'Expense',vendor:'Vendor',amount:'Amount',currency:'Currency'} }
}

const emptyValue = (field: Field) => field.type === 'number' ? '0' : field.type === 'date' ? new Date().toISOString().slice(0,10) : field.key === 'currency' ? 'NPR' : field.key === 'unit' ? 'pcs' : ''

export default function ErpWorkspace({ companyId, module }: { companyId: string; module: ModuleKey }) {
 const config = configs[module]
 const [rows,setRows] = useState<Record<string, any>[]>([])
 const [values,setValues] = useState<Record<string,string>>({})
 const [editing,setEditing] = useState<string|null>(null)
 const [loading,setLoading] = useState(true)
 const [saving,setSaving] = useState(false)
 const [query,setQuery] = useState('')
 const [error,setError] = useState('')
 const [notice,setNotice] = useState('')

 const load = useCallback(async () => {
  if (!supabase || !companyId) return
  setLoading(true); setError('')
  const {data,error:loadError} = await supabase.from(config.table).select('*').eq('company_id',companyId).order('created_at',{ascending:false})
  if (loadError) setError(loadError.message)
  else setRows((data || []) as Record<string,any>[])
  setLoading(false)
 },[companyId,config.table])

 useEffect(()=>{ void load() },[load])
 const filtered = useMemo(()=>rows.filter(row=>config.columns.some(key=>String(row[key] ?? '').toLowerCase().includes(query.toLowerCase()))),[rows,query,config.columns])

 function startNew(){setEditing(null);setValues(Object.fromEntries(config.fields.map(field=>[field.key,emptyValue(field)])));setNotice('');setError('')}
 function startEdit(row:Record<string,any>){setEditing(String(row.id));setValues(Object.fromEntries(config.fields.map(field=>[field.key,String(row[field.key] ?? '')])));setNotice('');setError('')}
 function closeForm(){setEditing(null);setValues({})}

 async function submit(event:FormEvent){
  event.preventDefault()
  if(!supabase)return
  setSaving(true);setError('');setNotice('')
  const payload:Record<string,unknown>={company_id:companyId}
  for(const field of config.fields){
   const value=values[field.key] ?? ''
   payload[field.key]=field.type==='number' ? Number(value || 0) : value.trim() || null
  }
  if(module==='products' && !payload.unit) payload.unit='pcs'
  if(module==='expenses' && !payload.currency) payload.currency='NPR'
  const result=editing
   ? await supabase.from(config.table).update(payload).eq('id',editing).eq('company_id',companyId)
   : await supabase.from(config.table).insert(payload)
  if(result.error)setError(result.error.message)
  else{setNotice(editing?'Record updated.':'Record created.');closeForm();await load()}
  setSaving(false)
 }

 async function remove(row:Record<string,any>){
  if(!supabase || !window.confirm('Delete this record? This cannot be undone.'))return
  setError('');setNotice('')
  const {error:deleteError}=await supabase.from(config.table).delete().eq('id',row.id).eq('company_id',companyId)
  if(deleteError)setError(deleteError.message)
  else{setNotice('Record deleted.');await load()}
 }

 return <section className="panel erp-panel">
  <div className="section-head erp-heading"><div><span className="eyebrow">BUSINESS MANAGEMENT</span><h1>{config.title}</h1><p>{config.description}</p></div><button className="primary" onClick={startNew}><Plus size={16}/> Add {module==='customers'?'customer':module==='products'?'product':module==='warehouses'?'warehouse':'expense'}</button></div>
  {error&&<div className="alert error">{error}<button onClick={()=>setError('')}>×</button></div>}
  {notice&&<div className="alert success">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  {editing!==null || Object.keys(values).length>0 ? <form className="erp-form" onSubmit={submit}>
   <div className="erp-form-head"><strong>{editing?'Edit record':'New record'}</strong><button type="button" className="icon-button" onClick={closeForm}><X size={16}/></button></div>
   <div className="erp-fields">{config.fields.map(field=><label key={field.key}>{field.label}{field.type==='textarea'?<textarea required={field.required} value={values[field.key]??''} onChange={e=>setValues(old=>({...old,[field.key]:e.target.value}))}/>:field.type==='select'?<select required={field.required} value={values[field.key]??''} onChange={e=>setValues(old=>({...old,[field.key]:e.target.value}))}><option value="">Choose…</option>{(field.options||[]).map(option=><option key={option} value={option}>{option.replaceAll('_',' ')}</option>)}</select>:<input type={field.type||'text'} min={field.type==='number'?0:undefined} step={field.type==='number'?'0.01':undefined} required={field.required} placeholder={field.placeholder} value={values[field.key]??''} onChange={e=>setValues(old=>({...old,[field.key]:e.target.value}))}/>}</label>)}</div>
   <div className="erp-form-actions"><button type="button" className="secondary" onClick={closeForm}>Cancel</button><button className="primary" disabled={saving}><Save size={15}/>{saving?'Saving…':'Save record'}</button></div>
  </form>:null}
  <div className="erp-toolbar"><div className="erp-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={'Search '+config.title.toLowerCase()+'…'}/></div><button className="icon-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/></button><span>{filtered.length} records</span></div>
  {loading?<div className="erp-empty">Loading records…</div>:filtered.length===0?<div className="erp-empty"><strong>{query?'No matching records':'No records yet'}</strong><span>{query?'Try a different search.':'Add your first record to get started.'}</span></div>:<div className="erp-table-wrap"><table className="erp-table"><thead><tr>{config.columns.map(key=><th key={key}>{config.labels[key]||key}</th>)}<th>Actions</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}>{config.columns.map(key=><td key={key}>{key.endsWith('_price')||key==='amount'?Number(row[key]||0).toLocaleString():String(row[key]??'—')}</td>)}<td><div className="erp-row-actions"><button className="icon-button" title="Edit" onClick={()=>startEdit(row)}><Pencil size={15}/></button><button className="icon-button danger-icon" title="Delete" onClick={()=>void remove(row)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}
 </section>
}
