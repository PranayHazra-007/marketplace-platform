import {useState} from 'react'
import {Button} from '@/components/ui/button'
import {Panel,Facts,Select,Fields} from '../../customers/shared/UI'
import {advance,issues,progress,reviewing,type Order,type Exception,type Item,type Choice} from '../shared/domain'
import {useOperation,useCatalog} from '../shared/service'
import {Go} from '../shared/Listing'
export function Note({o,note}:{o:Order;note?:Order['notes'][number]}){
const [data,set]=useState({category:note?.category??'Operations',content:note?.content??''}),op=useOperation()
return <div className="space-y-3">{note&&<small>{note.by} · {note.updated}</small>}<Fields data={data} set={set} keys={['category','content']}/><Button permission="orders.update" disabled={op.pending||!data.content.trim()} onClick={()=>op.run({action:'note',id:o.id,noteId:note?.id,...data},()=>{if(!note)set({...data,content:''})})}>{note?'Update note':'Add note'}</Button></div>}
export function IssueForm({o,issue}:{o:Order;issue?:Exception}){
const [data,set]=useState<{type:Exception['type'];severity:Exception['severity'];description:string;shipmentId:string;assignee:string;status:Exception['status'];notes:string}>({type:'Allocation Failure',severity:'High',description:'',shipmentId:'',assignee:issue?.assignee||'Super Admin',status:'Under Review',notes:issue?.notes??''}),op=useOperation()
return <Panel title={issue?'Review exception':'Record exception'}><Fields data={data} set={set} keys={issue?['assignee','status','notes']:['type','severity','description']} choices={{type:issues,severity:['Low','Medium','High','Critical'],status:['Under Review','Awaiting Resolution','Resolved','Dismissed']}}/>
{!issue&&<Select title="Linked fulfillment" empty="None" options={o.shipments.map(t=>t.id)} value={data.shipmentId} set={shipmentId=>set({...data,shipmentId})}/>}
<Button permission="orders.update" disabled={op.pending} onClick={()=>op.run(issue?{action:data.status==='Resolved'?'resolve':'update',id:issue.id,notes:data.notes,status:data.status,assignee:data.assignee}:{action:'exception',id:o.id,type:data.type,description:data.description,severity:data.severity,shipmentId:data.shipmentId},()=>set({...data,description:''}))}>{issue?'Save review':'Record exception'}</Button></Panel>}
function Allocate({item,n,sites}:{item:Item;n:number;sites:Choice['sites']}){
const [warehouseId,select]=useState(''),[quantity,set]=useState(n),op=useOperation()
return <Panel title={item.sku+' · '+n+' remaining'}><div className="cu-line"><Select title="Warehouse" empty="Automatic" value={warehouseId} set={select} options={[...new Set(sites.map(s=>s.warehouseId))].map(id=>({id,name:sites.find(s=>s.warehouseId===id)!.warehouse+' · '+sites.filter(x=>x.warehouseId===id).reduce((v,x)=>v+x.available,0)+' available'}))}/><label>Quantity<input type="number" min={1} max={n} value={quantity} onChange={e=>set(Number(e.target.value))}/></label><Button permission="orders.update" disabled={op.pending} onClick={()=>op.run({action:'allocate',ids:[item.parentId],itemId:item.id,warehouseId,quantity})}>Reserve & create outbound</Button></div></Panel>}
const labels={pick:'Pick',pack:'Pack',ready:'Ready for dispatch',dispatch:'Dispatch',transit:'In transit',out:'Out for delivery',deliver:'Confirm delivery'}
export function Fulfillment({o,focus}:{o:Order;focus:string}){
const catalog=useCatalog(),op=useOperation(),active=o.source==='Admin'&&o.confirmed&&!o.hold&&!reviewing(o)
return <>{!focus&&active&&o.items.map(i=>{const n=progress(o,i).unallocated;return n>0&&<Allocate key={i.id+n} item={i} n={n} sites={catalog.data?.find(x=>x.skuId===i.skuId)?.sites??[]}/>})}
{!o.shipments.length&&<Panel>No linked shipments. Confirm eligible orders before allocation.</Panel>}
{o.shipments.filter(t=>!focus||t.id===focus).map(t=>{
const next=advance(t.stage),carried=!!next&&!['pick','pack','ready'].includes(next)
// Shipping Management dispatches and delivers. A task it does not hold yet can only join a shipment.
const action=carried&&(t.shipmentId||next==='dispatch')?null:next,item=o.items.find(x=>x.id===t.itemId)!
return <Panel key={t.id} title={item.sku+' · '+t.stage}><Facts data={{Fulfillment:t.id,Warehouse:t.warehouse,Allocated:t.quantity,Picked:t.picked,Packed:t.packed,Reservation:t.reservationId,Shipment:t.shipmentId??t.tracking,Updated:t.updated}}/>
<div className="cu-line"><Go to={'fulfillment/'+t.id}>Task details</Go>{t.warehouseId&&<Go to={'/admin/warehouses/list/'+t.warehouseId}>Warehouse</Go>}{t.outboundId&&<Go to={'/admin/warehouses/outbound/'+t.outboundId}>Outbound</Go>}{t.shipmentId&&<Go to={'/admin/shipping/shipments/'+t.shipmentId}>Shipment</Go>}
{active&&next==='dispatch'&&!t.shipmentId&&<Go to={'/admin/shipping/shipments/create?order='+o.id}>Create shipment</Go>}
{active&&action&&<Button permission="orders.update" disabled={op.pending} onClick={()=>{const qty=action==='pick'||action==='pack'?prompt('Units to '+action,String(t.quantity-(action==='pick'?t.picked:t.packed))):undefined;if(qty!==null)op.run({id:t.id,action,quantity:qty===undefined?undefined:Number(qty)})}}>{labels[action]}</Button>}
{active&&action==='deliver'&&<Button permission="orders.update" variant="outline" onClick={()=>op.run({action:'fail',id:t.id})}>Failed delivery</Button>}</div></Panel>})}</>}