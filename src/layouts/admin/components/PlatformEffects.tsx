import { useEffect, useSyncExternalStore } from 'react';
import { signOut } from '@/modules/admin/auth/services/auth';
import { useAuthStore } from '@/stores/auth';
import { groupValues, maintenanceActive, settingsEvent } from '@/shared/configuration/store';

const subscribe = (change: () => void) => {
  window.addEventListener(settingsEvent, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(settingsEvent, change);
    window.removeEventListener('storage', change);
  };
};
/** Re-renders when settings are saved. The snapshot is a string so it stays stable between saves. */
export function useSettings(id: Parameters<typeof groupValues>[0]) {
  return JSON.parse(useSyncExternalStore(subscribe, () => JSON.stringify(groupValues(id)), () => JSON.stringify(groupValues(id)))) as ReturnType<typeof groupValues>;
}

/** Applies saved branding and the inactivity timeout, and shows the maintenance notice. */
export function PlatformEffects() {
  const brand = useSettings('general');
  const security = useSettings('security');
  const maintenance = useSettings('maintenance');

  useEffect(() => {
    const root = document.documentElement.style;
    // The factory colour keeps the theme's own light and dark values.
    if (brand.primaryColor === '#4359d8') root.removeProperty('--primary');
    else root.setProperty('--primary', String(brand.primaryColor));
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!brand.favicon) return;
    if (!icon) icon = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' }));
    icon.href = String(brand.favicon);
  }, [brand.primaryColor, brand.favicon]);

  const idle = Number(security.idleMinutes);
  useEffect(() => {
    if (!idle) return;
    let timer = 0;
    const expire = () => void signOut().finally(() => useAuthStore.getState().setUser(null));
    const restart = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, idle * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }));
    restart();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, restart));
    };
  }, [idle]);

  if (!maintenanceActive(maintenance)) return null;
  return (
    <div className="sys-banner" role="status">
      <strong>{String(maintenance.title)}</strong> (simulated maintenance is on; administrators keep access)
    </div>
  );
}
