import {useParams,useSearchParams} from 'react-router-dom'
import {Button} from '@/components/ui/button'
import {StatusBadge} from '@/components/common/StatusBadge'
import {Page,Panel,Photo,Facts,Wait} from '../../customers/shared/UI'
import {activeIssue,aggregate,groups,money,progress,reviewing,type Order} from '../shared/domain'
import {useOrder,useOperation,useRules} from '../shared/service'
import {Go} from '../shared/Listing'
import {Summary} from './Summary'
import {OrderPayments} from '../../payments/shared/OrderPayments'
import {ReturnsPanel} from '../../returns-refunds/shared/ReturnsPanel'
import {ReviewsPanel} from '../../reviews/shared/ReviewsPanel'
import {OrderShipments} from '../../shipping/shared/OrderShipments'
import {Fulfillment,IssueForm,Note} from './Operations'
const tabs=['Overview','Items','Seller orders','Fulfillment','Payment','Cancellations','Returns','Reviews','Exceptions','Notes','Timeline']
const start:Record<string,string>={'seller-orders':'Seller orders',fulfillment:'Fulfillment',cancellations:'Cancellations',exceptions:'Exceptions'}
export default function Details({section}:{section:string}){
const {id=''}=useParams(),[params,set]=useSearchParams(),q=useOrder(id),op=useOperation(),rules=useRules()
if(!q.data)return <Wait query={q}/>
const o=q.data,a=aggregate(o),admin=o.source==='Admin',open=admin&&a.count>0&&a.status!=='Completed',ids=[o.id],cfg=rules.data?.settings
const tab=params.get('tab')||start[section]||'Overview'
const enabled=open&&!o.hold&&!reviewing(o),paid=o.method==='Cash on Delivery'?cfg?.allowCOD:['Paid','Partially Refunded'].includes(o.payment)||(!cfg?.requirePrepaidSuccess&&o.payment!=='Failed')
return <Page title={id} description={o.created+' · '+o.source+(admin?'':' · Read-only historical snapshot')} actions={<><Go to={section}>Back to list</Go>{id!==o.id&&<Go to={'list/'+o.id}>{o.id}</Go>}<Go to={'/admin/customers/list/'+o.customerId}>Customer profile</Go></>}>
<Panel title={o.customer}><div className="cu-line"><strong>{money(a.total)}</strong>{[a.status,o.payment,a.stage].map((status,i)=><StatusBadge key={i} status={status}/>)}<span>{o.hold}</span></div>
{open&&<div className="cu-line">
{enabled&&!o.confirmed&&paid&&<Button permission="orders.confirm" onClick={()=>op.run({action:'confirm',ids})}>Confirm order</Button>}
{enabled&&o.confirmed&&a.unallocated>0&&<Button permission="orders.update" onClick={()=>op.run({action:'allocate',ids})}>Allocate remaining</Button>}
{!['Wallet','Cash on Delivery'].includes(o.method)&&['Pending','Authorized','Failed','Partially Paid'].includes(o.payment)&&<Button permission="orders.update" variant="outline" onClick={()=>op.run({action:'paid',ids})}>Simulate paid</Button>}
<Button variant="outline" onClick={()=>{if(o.hold)op.run({action:'release-hold',ids});else{const reason=prompt('Reason for hold');if(reason)op.run({action:'hold',ids,reason})}}}>{o.hold?'Release hold':'Place on hold'}</Button>
{cfg?.cancellation&&!!a.eligible&&!reviewing(o)&&<Go to={'cancellations/create?order='+o.id}>Request cancellation</Go>}
</div>}</Panel>
<div className="cu-line">{tabs.map(t=><Button key={t} size="sm" variant={tab===t?'default':'outline'} onClick={()=>set({tab:t})}>{t}</Button>)}</div>
{tab==='Overview'&&<Summary o={o}/>}
{tab==='Payment'&&<><OrderPayments orderId={o.id}/><Summary o={o}/></>}
{tab==='Items'&&o.items.map(i=>{
const p=progress(o,i)
return <Panel key={i.id} title={i.name}><div className="cu-line"><Photo row={{id:i.id,index:i.index,image:i.image,values:{Product:i.name}}}/><Go to={'/admin/products/'+i.productId}>{i.sku}</Go><Go to={'seller-orders/'+i.groupId}>{i.store}</Go></div><Facts data={{Variant:i.variant,Ordered:i.quantity,Allocated:p.allocated,Dispatched:p.dispatched,Delivered:p.delivered,Cancelled:p.cancelled,Returned:i.returned,Remaining:p.unallocated,Unit:money(i.price),Discount:money(i.discount),Tax:money(i.tax),Shipping:money(i.shipping),Total:money(i.total)}}/></Panel>})}
{tab==='Seller orders'&&groups(o).filter(g=>section!=='seller-orders'||g.id===id).map(g=>{
const i=g.items[0],tasks=o.shipments.filter(t=>g.items.some(line=>line.id===t.itemId))
return <Panel key={g.id} title={i.store+' · '+g.id}><Facts data={{Seller:i.seller,Products:g.items.map(x=>x.name+' × '+x.quantity).join(', '),Status:g.status,Fulfillment:g.stage,Subtotal:money(g.subtotal),Discount:money(g.discount),Shipping:money(g.shipping),Tax:money(g.tax),Total:money(g.total),Adjustments:money(g.adjustment),'Original estimated commission':money(g.commission),'Estimated merchandise earnings':money(g.earnings),Rules:g.items.map(x=>x.rule?x.rule.name+' · '+(x.rule.ratePercent??0)+'% + '+money(x.rule.fixedMinor??0):'No recorded rule').join(', ')}}/>
<div className="cu-line"><Go to={'seller-orders/'+g.id}>Seller order</Go>{i.sellerId&&<Go to={'/admin/sellers/list/'+i.sellerId}>Seller profile</Go>}{tasks.map(t=><Go key={t.id} to={'fulfillment/'+t.id}>{t.warehouse} · {t.stage}</Go>)}</div></Panel>})}
{tab==='Fulfillment'&&<>{admin&&<OrderShipments orderId={o.id}/>}<Fulfillment o={o} focus={section==='fulfillment'?id:''}/></>}
{tab==='Cancellations'&&<Reviews o={o} focus={section==='cancellations'?id:''}/>}
{tab==='Returns'&&<ReturnsPanel filter={{order:o.id}} create={admin&&o.items.some(i=>progress(o,i).delivered>i.returned)?o.id:undefined}/>}
{tab==='Reviews'&&<><ReviewsPanel filter={{order:o.id}} title="Product reviews of this order"/><ReviewsPanel filter={{order:o.id}} section="sellers" title="Seller ratings of this order"/><ReviewsPanel filter={{order:o.id}} section="delivery" title="Delivery feedback of this order"/></>}
{tab==='Exceptions'&&<>{admin&&<IssueForm o={o}/>} {!o.exceptions.length&&<Panel>No exceptions recorded.</Panel>}{o.exceptions.filter(x=>section!=='exceptions'||x.id===id).map(x=><Panel title={x.type+' · '+x.id} key={x.id}><Facts data={{Severity:x.severity,Description:x.description,Status:x.status,Assigned:x.assignee,Notes:x.notes,Created:x.date,Resolved:x.resolved}}/><div className="cu-line"><Go to={'exceptions/'+x.id}>Exception details</Go>{x.shipmentId&&<Go to={'fulfillment/'+x.shipmentId}>Shipment</Go>}{x.groupId&&<Go to={'seller-orders/'+x.groupId}>Seller order</Go>}</div>{admin&&activeIssue(x)&&<IssueForm o={o} issue={x}/>}</Panel>)}</>}
{tab==='Notes'&&<Panel title="Internal notes · administrators only">{admin&&<Note o={o}/>}{!o.notes.length&&<p>No notes recorded.</p>}{o.notes.map(n=><Note key={n.id+n.updated} o={o} note={n}/>)}</Panel>}
{tab==='Timeline'&&<Panel title="Activity timeline">{o.events.map(e=><article key={e.id} className="border-l-2 pl-4 py-2 break-words"><strong>{e.type}</strong><p>{e.description} {e.previous} {e.next&&' → '+e.next}</p><small>{e.date} · {e.by} · {e.reference}</small></article>)}</Panel>}
</Page>}
function Reviews({o,focus}:{o:Order;focus:string}){
const {run}=useOperation()
if(!o.cancellations.length)return <Panel>No cancellation requests.</Panel>
return <>{o.cancellations.filter(c=>!focus||focus===c.id).map(c=><Panel key={c.id} title={c.id+' · '+c.status}><Facts data={{Requested:c.by,Date:c.date,Reason:c.reason,Items:c.lines.map(l=>o.items.find(i=>i.id===l.itemId)?.sku+' × '+l.quantity).join(', '),Reviewer:c.reviewer,Resolved:c.resolved,Rejection:c.rejection,Adjustment:money(c.adjustment),Refund:c.refund?c.refund.id+' · '+c.refund.status+' · '+money(c.refund.amount):'None'}}/>
<div className="cu-line"><Go to={'cancellations/'+c.id}>Request details</Go>{c.refund&&<Go to={'/admin/returns-refunds/refund-requests/'+c.refund.id}>Refund request</Go>}{['Requested','Under Review'].includes(c.status)&&<>{c.status==='Requested'&&<Button permission="orders.cancel" onClick={()=>run({action:'review',id:c.id})}>Start review</Button>}<Button permission="orders.cancel" onClick={()=>run({action:'approve',id:c.id})}>Approve</Button><Button permission="orders.cancel" variant="outline" onClick={()=>{const reason=prompt('Rejection reason');if(reason)run({action:'reject',id:c.id,reason})}}>Reject</Button></>}</div></Panel>)}</>}