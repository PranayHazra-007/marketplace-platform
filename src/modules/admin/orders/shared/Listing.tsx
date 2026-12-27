import {Link,useSearchParams} from 'react-router-dom'
import type {ReactNode} from 'react'
import {Page,Table,type Actions,type FilterSpec} from '../../customers/shared/UI'
import type {Row} from '../../customers/shared/contracts'
import {Button} from '@/components/ui/button'
import {paymentMethods} from '../../dashboard/types'
import {root,stages,flow,payments,issues} from './domain'
import {loadOrders,useOperation} from './service'
export function Go({to,children}:{to:string;children:ReactNode}){return <Button variant="outline" asChild><Link to={to.startsWith('/')?to:root+to}>{children}</Link></Button>}
export function Listing({section,title,report}:{section:string;title:string;report?:string}){
const [params]=useSearchParams(),{run,pending}=useOperation()
const orders=['pending','list'].includes(section)
const filters:FilterSpec={from:'date',to:'date',customer:'text',seller:'options',category:'options',warehouse:'options',status:stages,payment:payments,fulfillment:flow,method:paymentMethods,source:['Admin','Storefront','Dashboard','Demo'],min:'number',max:'number'}
if(report){filters.product='options';filters.sku='text'}
if(section==='pending')filters.queue=['Confirmation','Payment','Allocation','Insufficient stock','Hold','Validation','Delayed']
if(section==='exceptions')Object.assign(filters,{issue:issues,severity:['Low','Medium','High','Critical'],review:['Open','Under Review','Awaiting Resolution','Resolved','Dismissed']})
if(section==='cancellations')filters.review=['Requested','Under Review','Completed','Rejected']
const batch=(ids:string[],action:'hold'|'allocate'|'confirm',done?:()=>void)=>{
const reason=action==='hold'?prompt('Reason for hold'):undefined
if(reason!==null)run({action,ids,reason},done)
}
function actions(r:Row):Actions{
const c=r.context!,url=root+'list/'+c.parent,admin=(c.source==='Admin'||c.source==='Storefront'),open=admin&&c.open==='true'
return {'Parent order':!orders&&url,'Seller profile':c.sellerId&&'/admin/sellers/list/'+c.sellerId,'Seller orders':url+'?tab=Seller orders',Fulfillment:url+'?tab=Fulfillment','Outbound task':c.outbound&&'/admin/warehouses/outbound/'+c.outbound,Timeline:url+'?tab=Timeline','Internal notes':admin&&url+'?tab=Notes',Confirm:admin&&c.canConfirm==='true'&&(()=>batch([c.parent],'confirm')),'Allocate stock':admin&&c.canAllocate==='true'&&(()=>batch([c.parent],'allocate')),'Place on hold':open&&!c.hold&&(()=>batch([c.parent],'hold')),'Release hold':open&&!!c.hold&&(()=>run({action:'release-hold',ids:[c.parent]})),'Request cancellation':admin&&c.canCancel==='true'&&root+'cancellations/create?order='+c.parent}
}
const table=<Table resource="customers" source={{key:section,load:f=>loadOrders(section,f)}} filters={filters} fixed={report?{report}:undefined} initial={Object.fromEntries(params)} columns actions={report?undefined:actions} to={report?undefined:r=>(orders?'list':section)+'/'+r.id} bulk={!orders?undefined:(ids,clear)=><>{(['confirm','allocate','hold'] as const).map(a=><Button size="sm" disabled={pending} key={a} onClick={()=>batch(ids,a,clear)}>{a}</Button>)}</>}/>
if(report)return table
return <Page title={title} description={orders?'Choose Admin under Source to manage live mock orders. Imported snapshots are read-only.':section==='fulfillment'?'Allocation creates a linked outbound task per item and location.':'Manage linked order records and inspect their history.'} actions={orders?<Go to="list/create">Create mock order</Go>:section==='cancellations'?<Go to="cancellations/create">Request cancellation</Go>:<Go to="list">All orders</Go>}>{table}</Page>
}