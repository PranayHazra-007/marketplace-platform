import {useState,useRef} from 'react'
import {useNavigate} from 'react-router-dom'
import {Button} from '@/components/ui/button'
import {Page,Panel,Facts,Photo,Wait,Select,Fields} from '../../customers/shared/UI'
import {useRows,useCustomer,useConfig} from '../../customers/shared/service'
import {customerSnapshot} from '../../customers/shared/checkout'
import {UnsavedWarning} from '../../attributes/components/Common'
import {paymentMethods} from '../../dashboard/types'
import {address,aggregate,sum,groups,money,root,type Draft} from '../shared/domain'
import {AppliedList} from '../../promotions/shared/UI'
import {useCatalog,useOperation,useRules,useQuote} from '../shared/service'
import {Go} from '../shared/Listing'
import {Summary} from './Summary'
import {usePaymentConfig} from '../../payments/shared/service'
const steps=['Customer','Products','Seller splits','Charges','Mock payment','Review']
export default function Create(){
const [step,go]=useState(0),[search,find]=useState(''),[term,filter]=useState(''),[code,typeCode]=useState('')
const [d,set]=useState<Draft>(()=>({token:crypto.randomUUID(),customerId:'',shippingId:'',billingId:'',method:'UPI',simulation:'Paid',discount:0,shipping:0,customerNote:'',lines:[]}))
const customers=useRows({resource:'customers',filters:{search,checkout:search?'':'1'}}),customer=useCustomer(d.customerId),config=useConfig(),rules=useRules(),products=useCatalog(),q=useQuote(d,step>=2),op=useOperation(),payments=usePaymentConfig(),nav=useNavigate(),committed=useRef(false)
const p=customer.data?.person,c=config.data,s=rules.data?.settings,o=q.data
if(!s||!c||!products.data)return <Wait query={!s?rules:!c?config:products}/>
if(!s.allowCreation)return <Page title="Mock orders disabled"><Go to="settings">Order settings</Go></Page>
const snap=customer.data&&customerSnapshot(customer.data,c.settings,c.groups)
const valid=p?.status==='Active'&&!customer.data?.restriction?.capabilities.includes('New orders')&&(!s.requireCustomer||snap?.orderEligible)
const update=(patch:Partial<Draft>)=>set({...d,...patch})
return <Page title="Create mock order" description="Only simulated payments. Never enter real payment credentials." actions={<Go to="list">Cancel</Go>}>
<UnsavedWarning dirty={!!d.customerId} pending={op.pending} committed={committed}/>
<div className="cu-line">{steps.map((name,i)=><Button size="sm" key={name} disabled={i>step} variant={step===i?'default':'outline'} onClick={()=>go(i)}>{i+1}. {name}</Button>)}</div>
{!step&&<Panel title="Select customer"><div className="cu-fields"><label>Search all customers (saved addresses shown first)<input value={search} onChange={e=>find(e.target.value)}/></label><Select title="Customer" empty="Select customer" options={(customers.data?.rows??[]).map(r=>({id:r.id,name:r.values.Customer+' · '+r.id}))} value={d.customerId} set={id=>update({customerId:id,shippingId:'',billingId:''})}/></div>
{!customers.data&&<Wait query={customers}/>}{d.customerId&&!p&&<Wait query={customer}/>}
{p&&snap&&<><div className="cu-line"><Photo row={{id:p.id,image:p.image,values:{Customer:p.name}}}/><strong>{p.name}</strong></div>
<Facts data={{Code:p.code,Email:p.email,Phone:p.phone,Status:p.status,Groups:c.groups.filter(g=>p.groups.includes(g.id)).map(g=>g.name).join(', '),Tier:c.tiers.find(t=>t.id===p.tier)?.name??p.tier,Rewards:p.points,Wallet:money(Math.round(p.balance*100))}}/>
{!valid&&<p role="alert">Ordering is restricted or verification is incomplete.</p>}
<div className="cu-fields">{(['shipping','billing'] as const).map(k=><Select key={k} title={k+' address'} empty={snap[k].length?'Choose address':'No saved address'} options={snap[k].map(a=>({id:a.id,name:address(a)}))} set={id=>update({[k+'Id']:id})} value={d[k==='shipping'?'shippingId':'billingId']}/>)}</div><Go to={'/admin/customers/list/'+p.id}>Customer profile</Go></>}</Panel>}
{step===1&&<Panel title="Product and variant selection"><label>Find by product, SKU, variant or seller<input value={term} onChange={e=>filter(e.target.value)}/></label>
{products.data.map(x=>{
const line=d.lines.find(l=>l.skuId===x.skuId),stock=sum(x.sites,l=>l.available)
if(!line&&![x.name,x.sku,x.variant,x.store].join(' ').toLowerCase().includes(term.toLowerCase()))return null
return <div key={x.skuId} className="cu-line border-b py-3"><Photo row={{id:x.skuId,image:x.image,index:x.index,values:{Product:x.name}}}/><div className="flex-1"><strong>{x.name} · {x.sku} {x.variant}</strong><p>{x.category} · {x.brand} · {x.type} · {x.store}</p><p>{money(x.price)} · {stock} available {x.backorder&&s.allowBackorders?' · Backorders allowed':''}</p></div>
{line&&<label>Quantity<input type="number" min={1} max={s.maximumQuantity} value={line.quantity} onChange={e=>update({lines:d.lines.map(l=>l===line?{...l,quantity:Number(e.target.value)}:l)})}/></label>}
<Button disabled={!line&&!stock&&!(s.allowBackorders&&x.backorder)} variant="outline" onClick={()=>update({lines:line?d.lines.filter(l=>l!==line):[...d.lines,{skuId:x.skuId,quantity:1,price:x.price}]})}>{line?'Remove':'Add'}</Button></div>})}</Panel>}
{step===3&&<Panel title="Charges in paise · 100 paise = ₹1"><Fields data={d} set={set} keys={s.allowDiscount?['discount','shipping','customerNote']:['shipping','customerNote']}/><p>Mock tax {s.taxBasisPoints/100}% · {s.taxInclusive?'Included':'Additional'}</p></Panel>}
{step===3&&<Panel title="Promotions"><div className="cu-line"><label>Coupon code<input value={code} maxLength={30} onChange={e=>typeCode(e.target.value)}/></label><Button type="button" variant="outline" disabled={!code.trim()||(d.coupons??[]).some(c=>c.toUpperCase()===code.trim().toUpperCase())} onClick={()=>{update({coupons:[...(d.coupons??[]),code.trim()]});typeCode('')}}>Apply</Button><label className="cu-check"><input type="checkbox" checked={!!d.automatic} onChange={e=>update({automatic:e.target.checked})}/>Apply automatic discounts</label></div>
<div className="cu-line">{(d.coupons??[]).map(c=><Button type="button" key={c} variant="outline" size="sm" aria-label={'Remove coupon '+c} onClick={()=>update({coupons:(d.coupons??[]).filter(x=>x!==c)})}>{c} ✕</Button>)}</div>
{o?.promotions?<AppliedList applied={o.promotions.applied} rejected={o.promotions.rejected??[]}/>:(d.coupons?.length||d.automatic)&&<p>Calculating…</p>}
<p>Prices are checked again when the order is created. A promotion that stopped applying blocks creation.</p></Panel>}
{step===4&&<Panel title="Simulate payment"><Fields data={d} set={set} keys={['Wallet','Cash on Delivery'].includes(d.method)?['method']:['method','simulation']} choices={{method:paymentMethods.filter(m=>(m!=='Wallet'||c.settings.wallet)&&(m!=='Cash on Delivery'||s.allowCOD)&&(!payments.data||payments.data.methods.some(x=>x.id==='method-'+m.toLowerCase().replaceAll(' ','-')&&x.active))),simulation:['Paid','Authorized','Pending','Failed']}}/>{d.method==='Wallet'&&<p>This will debit the customer’s mock wallet once.</p>}</Panel>}
{step>=2&&(!o?<Wait query={q}/>:<>{(step===2||step===5)&&groups(o).map(g=><Panel key={g.id} title={g.items[0].seller+' · '+g.items[0].store}>{g.items.map(i=><div key={i.id} className="cu-line"><Photo row={{id:i.id,image:i.image,index:i.index,values:{Product:i.name}}}/><span>{i.name} {i.variant} · {i.sku} × {i.quantity} · {money(i.total)}</span><span>{products.data?.find(x=>x.skuId===i.skuId)?.sites.map(l=>l.warehouse+' ('+l.available+')').join(', ')}</span></div>)}<Facts data={{Subtotal:money(g.subtotal),Total:money(g.total),'Estimated commission':money(g.commission)}}/></Panel>)}<Summary o={o}/></>)}
<div className="cu-line">{step>0&&<Button variant="outline" onClick={()=>go(step-1)}>Back</Button>}<Button disabled={op.pending||(step===0?!(valid&&p?.id===d.customerId&&d.shippingId&&d.billingId):step===1?!d.lines.length:step===5?(!o||q.isFetching):false)} onClick={()=>step===5?op.run({action:'create',draft:d.coupons?.length||d.automatic?{...d,expected:aggregate(o!).total}:d},id=>{committed.current=true;nav(root+'list/'+id,{replace:true})}):go(step+1)}>{step===5?'Create order':'Continue'}</Button></div>
</Page>}