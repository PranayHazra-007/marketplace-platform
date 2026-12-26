import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Overview = lazy(() => import('./overview/Overview'));
const Shipments = lazy(() => import('./shipments/Shipments'));
const CreateShipment = lazy(() => import('./shipments/Create'));
const ShipmentDetails = lazy(() => import('./shipments/Details'));
const Partners = lazy(() => import('./partners/Partners'));
const PartnerEditor = lazy(() => import('./partners/PartnerEditor'));
const PartnerDetails = lazy(() => import('./partners/PartnerDetails'));
const Zones = lazy(() => import('./zones/Zones'));
const ZoneEditor = lazy(() => import('./zones/ZoneEditor'));
const Serviceability = lazy(() => import('./serviceability/Serviceability'));
const ImportPins = lazy(() => import('./serviceability/Import'));
const Rates = lazy(() => import('./rates/Rates'));
const RateEditor = lazy(() => import('./rates/RateEditor'));
const Pickups = lazy(() => import('./pickups/Pickups'));
const CreatePickup = lazy(() => import('./pickups/CreatePickup'));
const PickupDetails = lazy(() => import('./pickups/PickupDetails'));
const Assignments = lazy(() => import('./assignments/Assignments'));
const CreateAssignment = lazy(() => import('./assignments/CreateAssignment'));
const AssignmentDetails = lazy(() => import('./assignments/AssignmentDetails'));
const Tracking = lazy(() => import('./tracking/Tracking'));
const TrackingDetails = lazy(() => import('./tracking/TrackingDetails'));
const Failed = lazy(() => import('./failed-deliveries/Failed'));
const FailedDetails = lazy(() => import('./failed-deliveries/FailedDetails'));
const Rto = lazy(() => import('./rto/Rto'));
const RtoDetails = lazy(() => import('./rto/RtoDetails'));
const Reports = lazy(() => import('./reports/Reports'));
const Settings = lazy(() => import('./settings/Settings'));

export const shippingRoutes: RouteObject = {
  path: 'shipping',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'shipments', element: <Shipments /> },
    { path: 'shipments/create', element: <CreateShipment /> },
    { path: 'shipments/:id', element: <ShipmentDetails /> },
    { path: 'partners', element: <Partners /> },
    { path: 'partners/create', element: <PartnerEditor /> },
    { path: 'partners/:id', element: <PartnerDetails /> },
    { path: 'partners/:id/edit', element: <PartnerEditor /> },
    { path: 'zones', element: <Zones /> },
    { path: 'zones/create', element: <ZoneEditor /> },
    { path: 'zones/:id/edit', element: <ZoneEditor /> },
    { path: 'serviceability', element: <Serviceability /> },
    { path: 'serviceability/import', element: <ImportPins /> },
    { path: 'rates', element: <Rates /> },
    { path: 'rates/create', element: <RateEditor /> },
    { path: 'rates/:id/edit', element: <RateEditor /> },
    { path: 'pickups', element: <Pickups /> },
    { path: 'pickups/create', element: <CreatePickup /> },
    { path: 'pickups/:id', element: <PickupDetails /> },
    { path: 'assignments', element: <Assignments /> },
    { path: 'assignments/create', element: <CreateAssignment /> },
    { path: 'assignments/:id', element: <AssignmentDetails /> },
    { path: 'tracking', element: <Tracking /> },
    { path: 'tracking/:shipmentId', element: <TrackingDetails /> },
    { path: 'failed-deliveries', element: <Failed /> },
    { path: 'failed-deliveries/:id', element: <FailedDetails /> },
    { path: 'rto', element: <Rto /> },
    { path: 'rto/:id', element: <RtoDetails /> },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
  ],
};
