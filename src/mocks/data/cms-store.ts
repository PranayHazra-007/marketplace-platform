import type { Settings, Store } from '@/modules/admin/cms/shared/types/domain';
import { seedCms } from './cms-demo';

export const cmsKey = 'commerce-admin-cms-v1';
export const cmsVersion = () => localStorage.getItem(cmsKey) ?? '';
export const defaultSettings: Settings = {
  language: 'English',
  timeZone: 'Asia/Kolkata',
  template: 'Standard',
  defaultStatus: 'Draft',
  requireReview: false,
  maxSections: 30,
  container: 'Default',
  spacing: 'Comfortable',
  productColumns: 4,
  categoryColumns: 6,
  recommended: {
    hero: '1920×600',
    promo: '1200×400',
    announcement: '1920×80',
    category: '1200×300',
  },
  aspect: '16:5',
  maxImageMb: 2,
  requireAlt: true,
  overlayOpacity: 30,
  autoplay: true,
  interval: 6,
  dots: true,
  transition: 'Slide',
  allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'application/pdf'],
  maxVideoMb: 20,
  maxAttachments: 10,
  storageWarningMb: 50,
  titlePattern: '{title} | Commerce Store',
  defaultDescription: 'Shop the latest products from trusted sellers.',
  defaultOgImage: '',
  defaultIndex: true,
  schedules: true,
  validateBeforePublish: true,
  versionRetention: 30,
  menuDepth: 3,
  approvedDomains: [],
  latency: 100,
};
const empty = (): Store => ({
  version: 1,
  seeded: false,
  revision: 0,
  sequence: 1000,
  entries: [],
  versions: [],
  media: [],
  folders: [],
  seo: [],
  redirects: [],
  schedules: [],
  blogCategories: [],
  activity: [],
  settings: defaultSettings,
});
/** Reads without creating the examples. Resolving a storefront preview must not start a seed. */
export function storedCms(): Store {
  const raw = cmsVersion();
  return raw ? (JSON.parse(raw) as Store) : empty();
}
export function readCms(): Store {
  const s = storedCms();
  if (s.seeded) return s;
  // The flag is saved first, so a failed or repeated seed never adds the examples twice.
  s.seeded = true;
  saveCms(s);
  try {
    seedCms();
  } catch (e) {
    console.warn('CMS examples were not created.', e);
  }
  return storedCms();
}
export function saveCms(s: Store) {
  s.revision++;
  localStorage.setItem(cmsKey, JSON.stringify(s));
}
