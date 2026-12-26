import {useState,useRef} from 'react'
import {Button} from '@/components/ui/button'
import {Page,Panel,Wait,Fields,Facts} from '../../customers/shared/UI'
import {UnsavedWarning} from '../../attributes/components/Common'
import {useRules,useOperation} from '../shared/service'
import {settingsSchema,type Settings as Rules} from '../shared/domain'
import {Go} from '../shared/Listing'
const sections:Record<string,(keyof Rules)[]>={'General · INR':['numberFormat','minimumMinor','maximumQuantity','allowCreation'],'Confirmation':['manualConfirmation','requirePrepaidSuccess','allowCOD','requireCustomer','requireAddress'],Allocation:['reserveAt','strategy','multipleLocations','partialAllocation','allowBackorders'],Cancellation:['cancellation','partialCancellation','requireReason','review'],Fulfillment:['partialFulfillment','delayHours'],'Mock pricing':['allowDiscount','taxInclusive','taxBasisPoints']}
export default function Settings(){
const q=useRules(),[draft,set]=useState<Rules>(),committed=useRef(false),op=useOperation()
if(!q.data)return <Wait query={q}/>
const value=draft??q.data.settings,w=q.data.warehouse,parsed=settingsSchema.safeParse(value)
return <Page title="Order settings" description="Use {SEQ} for the next number. Minimum is in paise. Tax uses basis points (100 = 1%). The marketplace currency is INR.">
<UnsavedWarning dirty={!!draft} pending={op.pending} committed={committed}/>
{Object.entries(sections).map(([title,keys])=><Panel key={title} title={title}><Fields data={value} set={set} keys={keys} choices={{reserveAt:['Confirmation','Allocation'],strategy:['Default first','Largest stock']}}/></Panel>)}
<Panel title="Warehouse controls"><Facts data={{Picking:w.requirePicking,Packing:w.requirePacking,Dispatch:w.requireDispatchConfirmation,'Partial dispatch':w.allowPartialDispatch}}/><Go to="/admin/warehouses/settings">Warehouse settings</Go></Panel>
{!parsed.success&&<p role="alert">{parsed.error.issues[0].message}</p>}
<Button permission="orders.manage" disabled={!draft||!parsed.success||op.pending} onClick={()=>op.run({action:'settings',settings:value},()=>set(undefined))}>Save settings</Button></Page>}