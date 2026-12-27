import {z} from 'zod'
import type {Address} from '../../customers/shared/domain'
import type {CommissionRule} from '../../sellers/shared/types'
import {paymentMethods} from '../../dashboard/types'
export const root='/admin/orders/'
export const stages=['Pending','Confirmed','Processing','Partially Fulfilled','Fulfilled','Completed','Partially Cancelled','Cancelled','On Hold'] as const
export const flow=['Unallocated','Partially Allocated','Allocated','Picking','Picked','Packing','Packed','Ready for Dispatch','Partially Dispatched','Dispatched','In Transit','Out for Delivery','Partially Delivered','Delivered','Failed Delivery'] as const
export const payments=['Pending','Authorized','Paid','Failed','Partially Refunded','Refunded'] as const
export const reasons=['Customer Changed Mind','Incorrect Product Ordered','Incorrect Address','Payment Issue','Product Unavailable','Seller Unable to Fulfill','Processing Delay','Duplicate Order','Other']
export const issues=['Insufficient Stock','Invalid SKU','Allocation Failure','Warehouse Unavailable','Restricted Customer','Restricted Seller','Payment Failure','Invalid Address','Picking Discrepancy','Packing Discrepancy','Dispatch Delay','Failed Delivery','Duplicate Order Warning'] as const
export const reports=['All orders','Pending orders','Customer','Seller','Product','Category','Warehouse','Order value','Cancellation','Fulfillment performance','Commission estimate','Order exceptions']
const natural=z.number().int().nonnegative().max(1e10),positive=natural.positive(),id=z.string().trim().min(1)
const bool=z.boolean()
export const settingsSchema=z.object({numberFormat:id.regex(/^[A-Z0-9-]*\{SEQ\}[A-Z0-9-]*$/,'Include {SEQ} once, using uppercase letters, digits and hyphens'),currency:z.literal('INR'),minimumMinor:natural,maximumQuantity:positive,allowCreation:bool,manualConfirmation:bool,requirePrepaidSuccess:bool,allowCOD:bool,requireCustomer:bool,requireAddress:bool,reserveAt:z.enum(['Confirmation','Allocation']),strategy:z.enum(['Default first','Largest stock']),multipleLocations:bool,partialAllocation:bool,allowBackorders:bool,cancellation:bool,partialCancellation:bool,requireReason:bool,review:bool,partialFulfillment:bool,delayHours:positive,allowDiscount:bool,taxInclusive:bool,taxBasisPoints:natural.max(10000)})
export type Settings=z.infer<typeof settingsSchema>
export const defaults:Settings={numberFormat:'ORD-ADMIN-{SEQ}',currency:'INR',minimumMinor:1,maximumQuantity:100,allowCreation:true,manualConfirmation:true,requirePrepaidSuccess:true,allowCOD:true,requireCustomer:true,requireAddress:true,reserveAt:'Allocation',strategy:'Default first',multipleLocations:true,partialAllocation:true,allowBackorders:true,cancellation:true,partialCancellation:true,requireReason:true,review:true,partialFulfillment:true,delayHours:48,allowDiscount:true,taxInclusive:true,taxBasisPoints:0}
export const draftSchema=z.object({token:z.uuid(),customerId:id,shippingId:id,billingId:id,lines:z.array(z.object({skuId:id,quantity:positive,price:natural})).min(1),discount:natural,shipping:natural,method:z.enum(paymentMethods),simulation:z.enum(['Paid','Pending','Failed','Authorized']),customerNote:z.string().max(2000)})
export type Draft=z.infer<typeof draftSchema>
export type StockSite={warehouseId:string;warehouse:string;locationId:string;stockId:string;available:number}
export type Choice={skuId:string;sku:string;productId:string;name:string;brand:string;category:string;categoryId:string;type:string;variant:string;image:string;index:number;price:number;cost:number|null;sellerId:string;seller:string;store:string;sites:StockSite[];backorder:boolean}
export type Item=Omit<Choice,'sites'|'backorder'>&{id:string;parentId:string;groupId:string;quantity:number;discount:number;shipping:number;tax:number;total:number;commission:number;rule:CommissionRule|null;returned:number;originalPrice?:number;taxIncluded?:boolean;deliveryDays?:[number,number];deliveryMethod?:string}
export type Shipment={id:string;itemId:string;warehouseId:string;warehouse:string;outboundId:string;reservationId:string;quantity:number;picked:number;packed:number;stage:typeof flow[number];tracking:string;updated:string}
export type Cancellation={id:string;groupId:string;lines:{itemId:string;quantity:number}[];reason:string;date:string;by:string;status:'Requested'|'Under Review'|'Approved'|'Rejected'|'Completed';reviewer:string;resolved:string;rejection:string;adjustment:number;refund?:{id:string;amount:number;status:'Pending'}}
export type Exception={id:string;type:typeof issues[number];description:string;severity:'Low'|'Medium'|'High'|'Critical';assignee:string;status:'Open'|'Under Review'|'Awaiting Resolution'|'Resolved'|'Dismissed';notes:string;date:string;resolved:string;shipmentId:string;groupId:string}
export type OrderEvent={id:string;type:string;reference:string;description:string;previous:string;next:string;by:string;date:string}
export type Order={id:string;token:string;source:'Dashboard'|'Admin'|'Demo'|'Storefront';currency:'INR';customerId:string;customer:string;code:string;phone:string;email:string;avatar:string;shipping:Address|null;billing:Address|null;city:string;customerNote:string;created:string;updated:string;by:string;items:Item[];shipments:Shipment[];confirmed:boolean;hold:string;payment:typeof payments[number];method:Draft['method'];paymentRef:string;taxInclusive:boolean;taxBasisPoints:number;cancellations:Cancellation[];exceptions:Exception[];notes:{id:string;category:string;content:string;by:string;created:string;updated:string}[];events:OrderEvent[]}
export type Store={orders:Order[];settings:Settings;sequence:number;revision:number}
export type Command=
|{action:'create';draft:Draft}
|{action:'settings';settings:Settings}
|{action:'confirm'|'allocate'|'hold'|'release-hold'|'paid';ids:string[];reason?:string;warehouseId?:string;itemId?:string;quantity?:number}
|{action:'note';id:string;noteId?:string;category:string;content:string}
|{action:'cancel';id:string;lines:Cancellation['lines'];reason:string}
|{action:'review'|'approve'|'reject';id:string;reason?:string}
|{action:'exception';id:string;type:Exception['type'];description:string;severity:Exception['severity'];shipmentId?:string}
|{action:'update'|'resolve';id:string;assignee:string;status:Exception['status'];notes:string}
|{action:'pick'|'pack'|'ready'|'dispatch'|'transit'|'out'|'deliver'|'fail';id:string;quantity?:number}
export const sum=<T,>(rows:T[],get:(x:T)=>number)=>rows.reduce((n,x)=>n+get(x),0)
export function check(value:unknown,message:string):asserts value{if(!value)throw Error(message)}
export const money=(minor:number)=> (minor/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
export const sent=(s:Shipment)=>['Dispatched','In Transit','Out for Delivery','Delivered','Failed Delivery'].includes(s.stage)
export function progress(o:Order,item:Item){
const tasks=o.shipments.filter(x=>x.itemId===item.id)
const allocated=sum(tasks,x=>x.quantity),dispatched=sum(tasks.filter(sent),x=>x.quantity),delivered=sum(tasks.filter(x=>x.stage==='Delivered'),x=>x.quantity)
const cancelled=sum(o.cancellations.filter(c=>c.status==='Completed'),c=>sum(c.lines.filter(l=>l.itemId===item.id),l=>l.quantity))
return {allocated,dispatched,delivered,cancelled,unallocated:item.quantity-cancelled-allocated,eligible:item.quantity-cancelled-dispatched}
}
export const portion=(amount:number,count:number,total:number)=>Number(BigInt(amount)*BigInt(count)/BigInt(total))
export function totals(items:Item[]){
const subtotal=sum(items,i=>i.price*i.quantity),discount=sum(items,i=>i.discount),shipping=sum(items,i=>i.shipping),tax=sum(items,i=>i.tax),total=sum(items,i=>i.total),commission=sum(items,i=>i.commission)
return {subtotal,discount,shipping,tax,total,commission,earnings:subtotal-discount-commission}
}
export function aggregate(o:Order,items=o.items){
const rows=items.map(i=>progress(o,i)),tasks=o.shipments.filter(t=>items.some(i=>i.id===t.itemId))
const cancelled=sum(rows,r=>r.cancelled),count=sum(items,i=>i.quantity)-cancelled,delivered=sum(rows,r=>r.delivered),dispatched=sum(rows,r=>r.dispatched),unallocated=sum(rows,r=>r.unallocated)
const stage:Shipment['stage']=!tasks.length?'Unallocated':tasks.some(t=>t.stage==='Failed Delivery')?'Failed Delivery':delivered===count?'Delivered':delivered?'Partially Delivered':dispatched&&dispatched<count?'Partially Dispatched':unallocated?'Partially Allocated':flow[Math.min(...tasks.map(t=>flow.indexOf(t.stage)))]
const status:typeof stages[number]=!count?'Cancelled':o.hold?'On Hold':delivered===count?'Completed':dispatched===count?'Fulfilled':cancelled?'Partially Cancelled':dispatched?'Partially Fulfilled':o.source==='Storefront'&&!o.confirmed?'Pending':tasks.length?'Processing':o.confirmed?'Confirmed':'Pending'
const adjustment=sum(items,i=>portion(i.total,progress(o,i).cancelled,i.quantity))
return {...totals(items),stage,status,adjustment,count,unallocated,dispatched,delivered,cancelled,eligible:count-dispatched}
}
export const groups=(o:Order)=>Array.from(new Set(o.items.map(i=>i.groupId))).map(id=>{const items=o.items.filter(i=>i.groupId===id);return {id,items,...aggregate(o,items)}})
export const reviewing=(o:Order)=>o.cancellations.some(c=>['Requested','Under Review'].includes(c.status))
export const activeIssue=(x:Exception)=>!['Resolved','Dismissed'].includes(x.status)
export const nextStage={Allocated:'pick',Picking:'pick',Picked:'pack',Packing:'pack',Packed:'ready','Ready for Dispatch':'dispatch',Dispatched:'transit','In Transit':'out','Out for Delivery':'deliver','Failed Delivery':'transit'} as const
export function advance(stage:Shipment['stage']){return Object.hasOwn(nextStage,stage)?nextStage[stage as keyof typeof nextStage]:undefined}

export const address=(a:Order['shipping'])=>a?[a.recipient,a.line1,a.line2,a.landmark,a.city,a.district,a.state,a.pin,a.country,a.phone].filter(Boolean).join(', '):'Not recorded'
