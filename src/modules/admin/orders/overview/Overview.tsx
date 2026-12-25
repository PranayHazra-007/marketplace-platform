import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Link} from 'react-router-dom'
import {ResponsiveContainer,BarChart,Bar,Tooltip,XAxis,YAxis} from 'recharts'
import {Button} from '@/components/ui/button'
import {Page,Panel,Wait,Metrics} from '../../customers/shared/UI'
import {todayKey} from '../../dashboard/utils/dates'
import {Go} from '../shared/Listing'
import {loadOrders} from '../shared/service'
import {root} from '../shared/domain'
const links:Record<string,string>={'Recent orders':'list','Awaiting confirmation':'pending?queue=Confirmation','Awaiting allocation':'pending?queue=Allocation','Awaiting payment':'pending?queue=Payment','Ready for dispatch':'fulfillment?fulfillment=Ready%20for%20Dispatch','Delayed orders':'pending?queue=Delayed','Pending cancellations':'cancellations?review=Requested','Critical exceptions':'exceptions?severity=Critical'}
export default function Overview(){
const [from,start]=useState(todayKey(new Date(Date.now()-29*86400000))),[to,end]=useState(todayKey())
const q=useQuery({queryKey:['admin','orders','overview',from,to],queryFn:()=>loadOrders('overview',{from,to})}),d=q.data
const range=new URLSearchParams({from,to}).toString()
return <Page title="Order overview" description="GMV includes shipping and tax less cancellations. Average value excludes fully cancelled orders." actions={<><Go to={'reports?'+range}>Report & export</Go><Go to="list/create">Create mock order</Go></>}>
<Panel><div className="cu-line"><label>From<input type="date" value={from} onChange={e=>start(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>end(e.target.value)}/></label><Button disabled={q.isFetching} onClick={()=>q.refetch()}>Refresh</Button></div></Panel>
{!d?<Wait query={q}/>:<><Metrics data={d.summary}/>{!d.summary['Total orders']&&<Panel>No orders in this period.</Panel>}
<div className="cu-pair">{Object.entries(d.panels).map(([name,rows])=><Panel title={name} key={name}>{rows.map(r=><div className="cu-line justify-between" key={r.id}><Link className="underline" to={root+(name==='Critical exceptions'?'exceptions/':name==='Pending cancellations'?'cancellations/':'list/')+r.id}>{r.values.Order}</Link><span>{r.values.Detail}</span></div>)}{!rows.length&&<p>No matching orders</p>}<Go to={links[name]+(links[name].includes('?')?'&':'?')+range}>View all</Go></Panel>)}</div>
<div className="cu-pair">{Object.entries(d.charts).map(([title,c])=><Panel key={title} title={title}><ResponsiveContainer width="100%" height={194}><BarChart data={Object.keys(c).sort().map(name=>({name,value:Number(c[name].toFixed(2))}))}><XAxis dataKey="name" fontSize={11} minTickGap={20}/><YAxis fontSize={11}/><Tooltip contentStyle={{color:'#12213c'}}/><Bar dataKey="value" name={title} fill="#5262db" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></Panel>)}</div></>}</Page>}