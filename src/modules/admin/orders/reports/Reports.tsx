import {useState} from 'react'
import {Page,Panel,Select} from '../../customers/shared/UI'
import {Listing} from '../shared/Listing'
import {reports} from '../shared/domain'
export default function Reports(){const [r,set]=useState(reports[0]);return <Page title="Order reports" description="INR values use original charges less completed cancellations. Commission is an estimate, never a payable balance."><Panel><Select title="Report" value={r} set={set} options={reports} empty=""/><p>Rows represent matching orders, seller splits, tasks or requests. Customer, category and SKU totals count remaining units. Warehouse totals use allocated units. Filters use the parent order date.</p></Panel><Listing key={r} section="reports" title={r} report={r}/></Page>}