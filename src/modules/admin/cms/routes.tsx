import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';

const Overview = lazy(() => import('./overview/Overview'));
const HomepageBuilder = lazy(() => import('./homepage-builder/HomepageBuilder'));
const HomepagePreview = lazy(() => import('./homepage-builder/HomepagePreview'));
const Banners = lazy(() => import('./banners/Banners'));
const BannerEditor = lazy(() => import('./banners/BannerEditor'));
const BannerDetails = lazy(() => import('./banners/BannerDetails'));
const HeroSliders = lazy(() => import('./hero-sliders/HeroSliders'));
const SliderEditor = lazy(() => import('./hero-sliders/SliderEditor'));
const FeaturedCategories = lazy(() => import('./featured-categories/FeaturedCategories'));
const CategoryCollectionEditor = lazy(
  () => import('./featured-categories/CategoryCollectionEditor'),
);
const FeaturedProducts = lazy(() => import('./featured-products/FeaturedProducts'));
const ProductCollectionEditor = lazy(() => import('./featured-products/ProductCollectionEditor'));
const PromotionalSections = lazy(() => import('./promotional-sections/PromotionalSections'));
const PromoSectionEditor = lazy(() => import('./promotional-sections/PromoSectionEditor'));
const NavigationMenus = lazy(() => import('./navigation-menus/NavigationMenus'));
const MenuEditor = lazy(() => import('./navigation-menus/MenuEditor'));
const FooterEditor = lazy(() => import('./footer/FooterEditor'));
const Pages = lazy(() => import('./pages/Pages'));
const PageEditor = lazy(() => import('./pages/PageEditor'));
const PageDetails = lazy(() => import('./pages/PageDetails'));
const PagePreview = lazy(() => import('./pages/PagePreview'));
const Blogs = lazy(() => import('./blogs/Blogs'));
const ArticleEditor = lazy(() => import('./blogs/ArticleEditor'));
const ArticleDetails = lazy(() => import('./blogs/ArticleDetails'));
const MediaLibrary = lazy(() => import('./media-library/MediaLibrary'));
const MediaDetails = lazy(() => import('./media-library/MediaDetails'));
const Seo = lazy(() => import('./seo/Seo'));
const Publishing = lazy(() => import('./publishing/Publishing'));
const ScheduleDetails = lazy(() => import('./publishing/ScheduleDetails'));
const CmsSettings = lazy(() => import('./settings/CmsSettings'));

const editable = (
  path: string,
  List: React.ElementType,
  Editor: React.ElementType,
): RouteObject[] => [
  { path, element: <List /> },
  { path: path + '/create', element: <Editor /> },
  { path: path + '/:id/edit', element: <Editor /> },
];
export const cmsRoutes: RouteObject = {
  path: 'cms',
  children: [
    { index: true, element: <Navigate to="overview" replace /> },
    { path: 'overview', element: <Overview /> },
    { path: 'homepage', element: <HomepageBuilder /> },
    { path: 'homepage/preview', element: <HomepagePreview /> },
    ...editable('banners', Banners, BannerEditor),
    { path: 'banners/:id', element: <BannerDetails /> },
    ...editable('hero-sliders', HeroSliders, SliderEditor),
    ...editable('featured-categories', FeaturedCategories, CategoryCollectionEditor),
    ...editable('featured-products', FeaturedProducts, ProductCollectionEditor),
    ...editable('promotional-sections', PromotionalSections, PromoSectionEditor),
    ...editable('navigation', NavigationMenus, MenuEditor),
    { path: 'footer', element: <FooterEditor /> },
    ...editable('pages', Pages, PageEditor),
    { path: 'pages/:id', element: <PageDetails /> },
    { path: 'pages/:id/preview', element: <PagePreview /> },
    ...editable('blogs', Blogs, ArticleEditor),
    { path: 'blogs/:id', element: <ArticleDetails /> },
    { path: 'media', element: <MediaLibrary /> },
    { path: 'media/:id', element: <MediaDetails /> },
    { path: 'seo', element: <Seo /> },
    { path: 'publishing', element: <Publishing /> },
    { path: 'publishing/:id', element: <ScheduleDetails /> },
    { path: 'settings', element: <CmsSettings /> },
  ],
};
