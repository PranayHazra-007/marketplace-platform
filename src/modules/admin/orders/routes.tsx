import {lazy} from 'react'
import {Navigate,type RouteObject} from 'react-router-dom'
const Overview=lazy(()=>import('./overview/Overview'))
const Orders=lazy(()=>import('./management/Orders'))
const Pending=lazy(()=>import('./pending/Pending'))
const Sellers=lazy(()=>import('./seller-orders/Sellers'))
const Fulfillment=lazy(()=>import('./fulfillment/Fulfillment'))
const Cancellations=lazy(()=>import('./cancellations/Cancellations'))
const Exceptions=lazy(()=>import('./exceptions/Exceptions'))
const Reports=lazy(()=>import('./reports/Reports'))
const Settings=lazy(()=>import('./settings/Settings'))
const Create=lazy(()=>import('./management/Create'))
const Details=lazy(()=>import('./management/Details'))
export const orderRoutes:RouteObject={path:'orders',children:[{index:true,element:<Navigate to="overview" replace/>},
{path:'overview',element:<Overview/>},{path:'list',element:<Orders/>},{path:'pending',element:<Pending/>},{path:'seller-orders',element:<Sellers/>},{path:'fulfillment',element:<Fulfillment/>},{path:'cancellations',element:<Cancellations/>},{path:'exceptions',element:<Exceptions/>},{path:'reports',element:<Reports/>},{path:'settings',element:<Settings/>},
{path:'list/create',element:<Create/>},{path:'cancellations/create',element:<Cancellations/>},
...['list','seller-orders','fulfillment','cancellations','exceptions'].map(path=>({path:path+'/:id',element:<Details section={path}/>}))
]}