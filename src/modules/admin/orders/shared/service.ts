import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'
import {apiRequest} from '@/services/api/client'
import type {Filters,Result} from '../../customers/shared/contracts'
import type {WarehouseSettings} from '../../warehouses/shared/types'
import type {Draft,Choice,Command,Settings,Order} from './domain'
const paths:Record<string,string>={list:'orders',pending:'orders/pending',overview:'orders/analytics',reports:'order-reports','seller-orders':'seller-orders',exceptions:'order-exceptions',fulfillment:'order-fulfillment',cancellations:'order-cancellations'}
const get=<T,>(path:string)=>apiRequest<T>('/admin/'+path)
const write=<T,>(path:string,data:unknown,method='POST')=>apiRequest<T>('/admin/'+path,{method,body:JSON.stringify(data)})
export const loadOrders=(section:string,filters:Filters)=>get<Result>(paths[section]+'?'+new URLSearchParams(filters))
const key=['admin','orders']
export const useOrder=(id:string)=>useQuery({queryKey:[...key,'record',id],queryFn:()=>get<Order>('orders/'+encodeURIComponent(id)),enabled:!!id})
export const useRules=()=>useQuery({queryKey:[...key,'settings'],queryFn:()=>get<{settings:Settings;warehouse:WarehouseSettings}>('order-settings')})
export const useCatalog=()=>useQuery({queryKey:[...key,'catalog'],queryFn:()=>get<Choice[]>('orders/catalog'),staleTime:0})
export const useQuote=(d:Draft,enabled:boolean)=>useQuery({queryKey:[...key,'quote',d],queryFn:()=>write<Order>('orders/quote',d),enabled,retry:false})
export function send(c:Command){
const post=(path:string,data:unknown=c,method?:string)=>write<{id:string}>(path,data,method)
if(c.action==='create')return post('orders',c.draft)
if(c.action==='settings')return post('order-settings',c.settings,'PATCH')
if('ids' in c)return post(c.ids.length>1?'orders/bulk/actions':'orders/'+c.ids[0]+'/'+c.action)
switch(c.action){
case 'note':return c.noteId?post('order-notes/'+c.noteId,c,'PATCH'):post('orders/'+c.id+'/notes')
case 'exception':return post('order-exceptions')
case 'resolve':return post('order-exceptions/'+c.id+'/resolve')
case 'update':return post('order-exceptions/'+c.id,c,'PATCH')
case 'cancel':return post('order-cancellations')
case 'review':case 'approve':case 'reject':return post('order-cancellations/'+c.id+'/'+c.action)
default:return post('order-fulfillment/'+c.id+'/'+c.action)
}
}
export function useOperation(){
const client=useQueryClient()
const m=useMutation({mutationFn:send,onSuccess:()=>{toast.success('Order records updated');void client.invalidateQueries()},onError:e=>toast.error(e.message)})
return {pending:m.isPending,run:(cmd:Command,done?:(id:string)=>void)=>{if(!m.isPending&&window.confirm('Confirm '+cmd.action.replace('-',' ')+'?'))m.mutate(cmd,{onSuccess:r=>done?.(r.id)})}}
}