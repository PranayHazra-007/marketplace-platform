import {useState,useRef} from 'react'
import {useLocation,useSearchParams,useNavigate} from 'react-router-dom'
import {Page,Panel,Wait,Select} from '../../customers/shared/UI'
import {UnsavedWarning} from '../../attributes/components/Common'
import {Button} from '@/components/ui/button'
import {Listing,Go} from '../shared/Listing'
import {useOrder,useOperation} from '../shared/service'
import {progress,groups,reasons,root} from '../shared/domain'
export default function Cancellations(){const l=useLocation();return l.pathname.endsWith('/create')?<Request key={l.search}/>:<Listing title="Cancellations" section="cancellations"/>}
function Request(){
const [params,set]=useSearchParams(),id=params.get('order')||'',[number,input]=useState(id),[reason,choose]=useState(reasons[0]),[qty,change]=useState<Record<string,number>>({}),committed=useRef(false)
const q=useOrder(id),o=q.data,op=useOperation(),nav=useNavigate()
const lines=o?.items.map(i=>({itemId:i.id,quantity:qty[i.id]??progress(o,i).eligible})).filter(l=>l.quantity!==0)??[]
return <Page title="Request cancellation" description="Only undispatched units are eligible. Paid adjustments create pending refund requirements." actions={<Go to="cancellations">Cancellations</Go>}>
<UnsavedWarning dirty={!!Object.keys(qty).length} pending={op.pending} committed={committed}/>
<Panel><div className="cu-line"><label>Admin order number<input value={number} onChange={e=>input(e.target.value)}/></label><Button onClick={()=>set({order:number.trim()})}>Find order</Button></div></Panel>
{id&&!o&&<Wait query={q}/>}
{o&&((o.source!=='Admin'&&o.source!=='Storefront')?<Panel>Historical snapshot · read only</Panel>:<Panel title={o.id}><div className="cu-line"><Button variant="outline" onClick={()=>change({})}>Whole order</Button>{groups(o).map(g=><Button key={g.id} variant="outline" onClick={()=>change(Object.fromEntries(o.items.map(i=>[i.id,i.groupId===g.id?progress(o,i).eligible:0])))}>{g.items[0].store} only</Button>)}</div>
<div className="cu-fields">{o.items.map(i=>{const n=progress(o,i).eligible;return <label key={i.id}>{i.name} · {i.sku} ({n} eligible)<input type="number" min={0} max={n} value={qty[i.id]??n} onChange={e=>change({...qty,[i.id]:Number(e.target.value)})}/></label>})}<Select title="Reason" empty="" options={reasons} value={reason} set={choose}/></div>
<Button disabled={op.pending||!lines.length} onClick={()=>op.run({action:'cancel',id:o.id,lines,reason},ref=>{committed.current=true;nav(root+'cancellations/'+ref)})}>Request cancellation</Button></Panel>)}</Page>}