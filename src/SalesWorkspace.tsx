import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Plus, Trash2, ShoppingCart, RefreshCw } from 'lucide-react'

type Product={id:string;name:string;sku:string|null;sale_price:number;tax_rate:number;is_active:boolean}
type Customer={id:string;name:string}
type CartLine={product:Product;quantity:number;price:number}

export default function SalesWorkspace({companyId}:{companyId:string}){
 const [products,setProducts]=useState<Product[]>([])
 const [customers,setCustomers]=useState<Customer[]>([])
 const [sales,setSales]=useState<Record<string,any>[]>([])
 const [cart,setCart]=useState<CartLine[]>([])
 const [customerId,setCustomerId]=useState('')
 const [productId,setProductId]=useState('')
 const [quantity,setQuantity]=useState('1')
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const selected=products.find(p=>p.id===productId)
 const subtotal=useMemo(()=>cart.reduce((sum,line)=>sum+line.quantity*line.price,0),[cart])
 const taxTotal=useMemo(()=>cart.reduce((sum,line)=>sum+(line.quantity*line.price*Number(line.product.tax_rate||0)/100),0),[cart])
 const grandTotal=subtotal+taxTotal

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [p,c,s]=await Promise.all([
   supabase.from('products').select('id,name,sku,sale_price,tax_rate,is_active').eq('company_id',companyId).eq('is_active',true).order('name'),
   supabase.from('customers').select('id,name').eq('company_id',companyId).eq('is_active',true).order('name'),
   supabase.from('sales').select('id,sale_number,status,grand_total,currency,sold_at').eq('company_id',companyId).order('sold_at',{ascending:false}).limit(30)
  ])
  if(p.error||c.error||s.error)setError(p.error?.message||c.error?.message||s.error?.message||'Could not load sales data.')
  setProducts((p.data||[]) as Product[]);setCustomers((c.data||[]) as Customer[]);setSales((s.data||[]) as Record<string,any>[])
  setLoading(false)
 },[companyId])
 useEffect(()=>{void load()},[load])

 function addLine(){
  if(!selected)return
  const qty=Number(quantity)
  if(!Number.isFinite(qty)||qty<=0){setError('Enter a quantity greater than zero.');return}
  setCart(old=>{const found=old.find(line=>line.product.id===selected.id);return found?old.map(line=>line.product.id===selected.id?{...line,quantity:line.quantity+qty}:line):[...old,{product:selected,quantity:qty,price:Number(selected.sale_price||0)}]})
  setProductId('');setQuantity('1');setError('')
 }
 async function createDraft(event:FormEvent){
  event.preventDefault()
  if(!supabase||!cart.length)return
  setSaving(true);setError('');setNotice('')
  const saleNumber='BP-'+new Date().toISOString().replace(/[-:.TZ]/g,'').slice(0,14)
  const {data:sale,error:saleError}=await supabase.from('sales').insert({company_id:companyId,sale_number:saleNumber,customer_id:customerId||null,status:'draft',currency:'NPR',subtotal:Number(subtotal.toFixed(2)),tax_total:Number(taxTotal.toFixed(2)),grand_total:Number(grandTotal.toFixed(2)),created_by:(await supabase.auth.getUser()).data.user?.id}).select('id').single()
  if(saleError||!sale){setError(saleError?.message||'Could not create sale.');setSaving(false);return}
  const items=cart.map(line=>({company_id:companyId,sale_id:sale.id,product_id:line.product.id,description:line.product.name,quantity:line.quantity,unit_price:line.price,tax_rate:Number(line.product.tax_rate||0),line_total:Number((line.quantity*line.price*(1+Number(line.product.tax_rate||0)/100)).toFixed(2))}))
  const {error:itemError}=await supabase.from('sale_items').insert(items)
  if(itemError){await supabase.from('sales').delete().eq('id',sale.id).eq('company_id',companyId);setError('Sale items could not be saved: '+itemError.message);setSaving(false);return}
  setCart([]);setCustomerId('');setNotice('Draft sale '+saleNumber+' saved. Stock has not been deducted.');await load();setSaving(false)
 }

 return <section className="panel erp-panel">
  <div className="section-head"><div><span className="eyebrow">POINT OF SALE</span><h1>Sales</h1><p>Create draft sales and review recent company transactions.</p></div><button className="icon-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/></button></div>
  {error&&<div className="alert error">{error}<button onClick={()=>setError('')}>×</button></div>}{notice&&<div className="alert success">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  <form className="pos-layout" onSubmit={createDraft}>
   <div className="pos-builder"><div className="pos-title"><ShoppingCart size={18}/><strong>New sale draft</strong></div>
    <label>Customer<select value={customerId} onChange={e=>setCustomerId(e.target.value)}><option value="">Walk-in customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <div className="pos-add-line"><label>Product<select value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose product…</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · NPR {Number(p.sale_price).toFixed(2)}</option>)}</select></label><label>Qty<input type="number" min="0.001" step="0.001" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><button type="button" className="primary" onClick={addLine} disabled={!selected}><Plus size={16}/> Add</button></div>
    <div className="pos-cart">{cart.length?cart.map(line=><div className="pos-cart-row" key={line.product.id}><div><strong>{line.product.name}</strong><small>{line.quantity} × NPR {line.price.toFixed(2)} · Tax {line.product.tax_rate||0}%</small></div><strong>NPR {(line.quantity*line.price).toFixed(2)}</strong><button type="button" className="icon-button danger-icon" onClick={()=>setCart(old=>old.filter(x=>x.product.id!==line.product.id))}><Trash2 size={15}/></button></div>):<div className="erp-empty">Choose products to add them to this sale.</div>}</div>
   </div>
   <aside className="pos-summary"><strong>Order summary</strong><div><span>Subtotal</span><span>NPR {subtotal.toFixed(2)}</span></div><div><span>Tax</span><span>NPR {taxTotal.toFixed(2)}</span></div><div className="pos-total"><span>Total</span><strong>NPR {grandTotal.toFixed(2)}</strong></div><p>Saving creates a draft only. It does not collect payment or deduct inventory.</p><button className="primary full" disabled={saving||!cart.length}>{saving?'Saving…':'Save draft sale'}</button></aside>
  </form>
  <div className="section-head recent-sales"><div><h3>Recent sales</h3><p>Latest 30 sales for this company.</p></div></div>
  {loading?<div className="erp-empty">Loading sales…</div>:sales.length===0?<div className="erp-empty">No sales recorded yet.</div>:<div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>Sale</th><th>Date</th><th>Status</th><th>Total</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td>{s.sale_number}</td><td>{new Date(s.sold_at).toLocaleDateString()}</td><td><span className="sale-status">{s.status}</span></td><td>NPR {Number(s.grand_total||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}</tbody></table></div>}
 </section>
}
