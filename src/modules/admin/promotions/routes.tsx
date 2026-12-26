import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';

const Overview = lazy(() => import('./overview/Overview'));
const Simulator = lazy(() => import('./overview/Simulator'));
const Coupons = lazy(() => import('./coupons/Coupons'));
const CouponEditor = lazy(() => import('./coupons/CouponEditor'));
const CouponDetails = lazy(() => import('./coupons/CouponDetails'));
const Automatic = lazy(() => import('./automatic-discounts/AutomaticDiscounts'));
const AutomaticEditor = lazy(() => import('./automatic-discounts/AutomaticDiscountEditor'));
const AutomaticDetails = lazy(() => import('./automatic-discounts/AutomaticDiscountDetails'));
const Flash = lazy(() => import('./flash-sales/FlashSales'));
const FlashEditor = lazy(() => import('./flash-sales/FlashSaleEditor'));
const FlashDetails = lazy(() => import('./flash-sales/FlashSaleDetails'));
const Bogo = lazy(() => import('./bogo/Bogo'));
const BogoEditor = lazy(() => import('./bogo/BogoEditor'));
const BogoDetails = lazy(() => import('./bogo/BogoDetails'));
const Seller = lazy(() => import('./seller-promotions/SellerPromotions'));
const SellerEditor = lazy(() => import('./seller-promotions/SellerPromotionEditor'));
const SellerDetails = lazy(() => import('./seller-promotions/SellerPromotionDetails'));
const Customer = lazy(() => import('./customer-offers/CustomerOffers'));
const CustomerEditor = lazy(() => import('./customer-offers/CustomerOfferEditor'));
const CustomerDetails = lazy(() => import('./customer-offers/CustomerOfferDetails'));
const Shipping = lazy(() => import('./free-shipping/FreeShipping'));
const ShippingEditor = lazy(() => import('./free-shipping/FreeShippingEditor'));
const ShippingDetails = lazy(() => import('./free-shipping/FreeShippingDetails'));
const Campaigns = lazy(() => import('./campaigns/Campaigns'));
const CampaignEditor = lazy(() => import('./campaigns/CampaignEditor'));
const CampaignDetails = lazy(() => import('./campaigns/CampaignDetails'));
const Usage = lazy(() => import('./usage-history/UsageHistory'));
const Redemption = lazy(() => import('./usage-history/RedemptionDetails'));
const Reports = lazy(() => import('./reports/Reports'));
const Settings = lazy(() => import('./settings/Settings'));

const crud = (
  path: string,
  List: React.ElementType,
  Editor: React.ElementType,
  Details: React.ElementType,
): RouteObject[] => [
  { path, element: <List /> },
  { path: path + '/create', element: <Editor /> },
  { path: path + '/:id', element: <Details /> },
  { path: path + '/:id/edit', element: <Editor /> },
];
export const promotionRoutes: RouteObject = {
  path: 'promotions',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'overview/simulator', element: <Simulator /> },
    ...crud('coupons', Coupons, CouponEditor, CouponDetails),
    ...crud('automatic-discounts', Automatic, AutomaticEditor, AutomaticDetails),
    ...crud('flash-sales', Flash, FlashEditor, FlashDetails),
    ...crud('bogo', Bogo, BogoEditor, BogoDetails),
    ...crud('seller-promotions', Seller, SellerEditor, SellerDetails),
    ...crud('customer-offers', Customer, CustomerEditor, CustomerDetails),
    ...crud('free-shipping', Shipping, ShippingEditor, ShippingDetails),
    ...crud('campaigns', Campaigns, CampaignEditor, CampaignDetails),
    { path: 'usage-history', element: <Usage /> },
    { path: 'usage-history/:id', element: <Redemption /> },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
  ],
};
