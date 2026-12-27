import { CartContext, useCartController } from '../cart/useCart';
import { WishlistContext, useWishlistController } from '../wishlist/useWishlist';
import { useInitialize } from '../auth/hooks';
import { useEffect } from 'react';
import { Outlet, ScrollRestoration, useMatches } from 'react-router-dom';
import { useStoreData, useSyncStore } from '../services/storefront';
import { AnnouncementBar, BottomBar, Header } from '../components/header';
import { Container } from '../components/common';
import { Footer } from '../components/footer';
import { ErrorState, PageSkeleton } from '../components/feedback';
import '../storefront.css';
export default function StorefrontLayout() {
  useSyncStore();
  useInitialize();
  const wishlist = useWishlistController();
  const cart = useCartController();
  const config = useStoreData('config'),
    categories = useStoreData('categories'),
    nav = useStoreData('navigation'),
    announcements = useStoreData('announcements'),
    footer = useStoreData('footer');
  const matches = useMatches(),
    meta = matches.at(-1)?.handle as { title: string; layout: string } | undefined;
  useEffect(() => {
    document.title = [meta?.title, config.data?.name].filter(Boolean).join(' | ');
  }, [meta, config.data]);
  const failed = [config, categories, nav, announcements, footer].find((q) => q.isError);
  if (failed) return <ErrorState retry={() => failed.refetch()} />;
  if (!config.data || !categories.data || !nav.data || !footer.data || !announcements.data)
    return <PageSkeleton />;
  return (
    <CartContext.Provider value={cart}>
      <WishlistContext.Provider value={wishlist}>
        <div className="sf sf-page">
          <a className="sf-skip" href="#store-content">
            Skip to content
          </a>
          {meta?.layout !== 'checkout' && (
            <>
              <AnnouncementBar items={announcements.data} />
              <Header config={config.data} links={nav.data} items={categories.data} />
            </>
          )}
          <main id="store-content" tabIndex={-1}>
            <Container>
              <Outlet context={{ config: config.data, categories: categories.data }} />
            </Container>
          </main>
          {meta?.layout !== 'checkout' && <Footer config={config.data} data={footer.data} />}
          {meta?.layout !== 'checkout' && <BottomBar />}
          <ScrollRestoration />
        </div>
      </WishlistContext.Provider>
    </CartContext.Provider>
  );
}
