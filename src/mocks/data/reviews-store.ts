import type { Settings, Store } from '@/modules/admin/reviews/shared/domain';
import { seedReviews } from './reviews-demo';

// shortcut: one localStorage document per module, like the other modules. Move to tables with a backend.
export const reviewsKey = 'commerce-admin-reviews-v1';
export const reviewsVersion = () => localStorage.getItem(reviewsKey) ?? '';

export const defaultSettings: Settings = {
  latency: 100,
  productReviews: true,
  sellerRatings: true,
  deliveryFeedback: true,
  scale: 5,
  detailedRatings: true,
  recommendations: true,
  requireVerified: true,
  requireDelivered: true,
  windowDays: 90,
  maxPerItem: 1,
  allowEditing: true,
  manualModeration: true,
  moderateUpdates: true,
  requireReasons: true,
  moderateMedia: true,
  escalationDays: 3,
  policy:
    'Reviews describe a real experience. Criticism is welcome. Spam, harassment, private details and unrelated content are not.',
  images: true,
  videos: true,
  fileTypes: 'image/jpeg, image/png, image/webp, video/mp4, video/webm',
  maxImages: 5,
  maxFileMb: 5,
  maxVideoSeconds: 60,
  sellerReplies: true,
  adminReplies: true,
  moderateSellerReplies: true,
  allowReplyEditing: true,
  precision: 1,
  showVerified: true,
  showDistribution: true,
  showHelpful: true,
  showVariant: true,
  defaultSort: 'Most Recent',
  rewards: false,
  rewardPoints: 10,
  blockOwnVotes: true,
};
function initial(): Store {
  return {
    version: 1,
    seeded: false,
    sequence: 1000,
    revision: 0,
    products: [],
    sellers: [],
    deliveries: [],
    media: [],
    replies: [],
    reports: [],
    decisions: [],
    votes: [],
    activity: [],
    settings: defaultSettings,
  };
}
/** Reads the store without the examples. Order screens only need the settings. */
export function storedReviews(): Store {
  const raw = reviewsVersion();
  return raw ? (JSON.parse(raw) as Store) : initial();
}
export function readReviews(): Store {
  const s = storedReviews();
  if (s.seeded) return s;
  // The flag is saved first, so a failed or repeated seed never adds the examples twice.
  s.seeded = true;
  saveReviews(s);
  try {
    seedReviews();
  } catch (e) {
    console.warn('Review examples were not created.', e);
  }
  return storedReviews();
}
export function saveReviews(s: Store) {
  s.revision++;
  localStorage.setItem(reviewsKey, JSON.stringify(s));
}
