import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
const Overview = lazy(() => import('./overview/Overview'));
const ProductReviews = lazy(() => import('./product-reviews/ProductReviews'));
const MockSubmit = lazy(() => import('./product-reviews/MockSubmit'));
const ReviewDetails = lazy(() => import('./shared/ReviewDetails'));
const SellerRatings = lazy(() => import('./seller-ratings/SellerRatings'));
const DeliveryFeedback = lazy(() => import('./delivery-feedback/DeliveryFeedback'));
const Moderation = lazy(() => import('./moderation/Moderation'));
const Reported = lazy(() => import('./reported-reviews/Reported'));
const Media = lazy(() => import('./media/Media'));
const Replies = lazy(() => import('./replies/Replies'));
const Reports = lazy(() => import('./reports/Reports'));
const Settings = lazy(() => import('./settings/Settings'));
const record = (path: RecordPath, back: string, label: string) => (
  <ReviewDetails path={path} back={back} label={label} />
);
type RecordPath = 'reviews' | 'review-reports' | 'review-media' | 'review-replies';

export const reviewRoutes: RouteObject = {
  path: 'reviews',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'products', element: <ProductReviews /> },
    { path: 'products/create', element: <MockSubmit /> },
    { path: 'products/:id', element: record('reviews', 'products', 'All product reviews') },
    { path: 'sellers', element: <SellerRatings /> },
    { path: 'sellers/:id', element: record('reviews', 'sellers', 'All seller ratings') },
    { path: 'delivery', element: <DeliveryFeedback /> },
    { path: 'delivery/:id', element: record('reviews', 'delivery', 'All delivery feedback') },
    { path: 'moderation', element: <Moderation /> },
    { path: 'moderation/:id', element: record('reviews', 'moderation', 'Moderation queue') },
    { path: 'reported', element: <Reported /> },
    { path: 'reported/:id', element: record('review-reports', 'reported', 'All reported reviews') },
    { path: 'media', element: <Media /> },
    { path: 'media/:id', element: record('review-media', 'media', 'All review media') },
    { path: 'replies', element: <Replies /> },
    { path: 'replies/:id', element: record('review-replies', 'replies', 'All replies') },
    { path: 'reports', element: <Reports /> },
    { path: 'settings', element: <Settings /> },
  ],
};
