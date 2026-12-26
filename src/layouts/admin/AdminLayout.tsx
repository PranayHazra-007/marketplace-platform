import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LoadingSkeleton } from '@/components/feedback/States';
import { DialogPanel } from '@/components/ui/dialog';
import { env } from '@/config/env';
import { getAdminPage } from '@/config/admin-navigation';
import { AccessBoundary } from '@/shared/access-control/components';
import { usePreferences } from '@/stores/preferences';
import { cn } from '@/lib/utils';
import { Header } from './components/Header';
import { PlatformEffects } from './components/PlatformEffects';
import { Sidebar } from './components/Sidebar';

export function AdminLayout() {
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const title = getAdminPage(pathname)?.label;
    document.title = title ? title + ' | ' + env.appName : env.appName;
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 960px)');
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMobileOpen(false);
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  return (
    <div className={cn('admin-shell', collapsed && 'admin-shell-collapsed')}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="desktop-sidebar">
        <Sidebar collapsed={collapsed} />
      </aside>
      <div className="admin-workspace">
        <Header onMobileMenu={() => setMobileOpen(true)} mobileTrigger={mobileTrigger} />
        <main className="admin-content" id="main-content" tabIndex={-1}>
          <PlatformEffects />
          <Suspense fallback={<LoadingSkeleton className="route-skeleton" label="Loading page" />}>
            <AccessBoundary>
              <Outlet />
            </AccessBoundary>
          </Suspense>
        </main>
      </div>
      <DialogPanel
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        title={env.appName}
        placement="left"
        className="mobile-navigation-panel"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          mobileTrigger.current?.focus();
        }}
      >
        <Sidebar mobile onNavigate={() => setMobileOpen(false)} />
      </DialogPanel>
    </div>
  );
}
