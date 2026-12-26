import {Facts,Panel,Photo} from '../../customers/shared/UI'
import {address,aggregate,money,sum,type Order} from '../shared/domain'

export function Summary({o}:{o:Order}){
const a=aggregate(o),paid=['Paid','Refunded','Partially Refunded'].includes(o.payment)
return <div className="cu-pair"><Panel title="Customer snapshot"><div className="cu-line"><Photo row={{id:o.customerId,image:o.avatar,values:{Customer:o.customer}}}/><strong>{o.customer}</strong></div><Facts data={{Code:o.code,Email:o.email,Phone:o.phone,City:o.city,Shipping:address(o.shipping),Billing:address(o.billing),'Customer note':o.customerNote}}/></Panel>
<Panel title="Order pricing"><Facts data={{Subtotal:money(a.subtotal),Discount:money(a.discount),Shipping:money(a.shipping),[o.taxInclusive?'Included tax':'Additional tax']:money(a.tax),'Grand total':money(a.total),Adjustments:money(-a.adjustment),Method:o.method,'Mock paid':money(paid?a.total:0),Pending:money(paid?0:a.total-a.adjustment),'Refund required':money(sum(o.cancellations,c=>c.refund?.amount??0))}}/></Panel></div>}