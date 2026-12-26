import type { Settings, Store } from '@/modules/admin/promotions/shared/domain';
import { seedPromotions } from './promotion-demo';

export const promotionKey = 'commerce-admin-promotions-v1';
export const promotionVersion = () => localStorage.getItem(promotionKey) ?? '';
export const defaultSettings: Settings = {
  enabled: true,
  codeFormat: 'SAVE-{RANDOM}',
  currency: 'INR',
  timeZone: 'Asia/Kolkata',
  funding: 'Platform-funded',
  coupons: true,
  maximumCoupons: 1,
  customerLimit: 1,
  caseInsensitive: true,
  couponApproval: false,
  automatic: true,
  stacking: true,
  maximumCombined: 5000,
  priority: 100,
  conflict: 'Best eligible discount',
  flashSales: true,
  flashUnits: 5,
  scheduledFlashSales: true,
  quotaPolicy: 'Reserve when the order is created',
  firstOrder: true,
  groups: true,
  tiers: true,
  segments: true,
  reservationMinutes: 30,
  releaseReservations: true,
  restoration: 'Restore usage and budget',
  budgetEnforcement: 'Reject the promotion',
  commission: 'After seller-funded discounts',
  latency: 100,
};
/** Reads the store without creating the examples. Pricing an order must not start a seed. */
export function storedPromotions(): Store {
  const raw = promotionVersion();
  return raw
    ? (JSON.parse(raw) as Store)
    : {
        version: 1,
        seeded: false,
        revision: 0,
        sequence: 1000,
        promotions: [],
        campaigns: [],
        redemptions: [],
        activity: [],
        settings: defaultSettings,
      };
}
export function readPromotions(): Store {
  const s = storedPromotions();
  if (s.seeded) return s;
  // The flag is saved first, so a failed or repeated seed never adds the examples twice.
  s.seeded = true;
  savePromotions(s);
  try {
    seedPromotions();
  } catch (e) {
    console.warn('Promotion examples were not created.', e);
  }
  return storedPromotions();
}
export function savePromotions(s: Store) {
  s.revision++;
  localStorage.setItem(promotionKey, JSON.stringify(s));
}
