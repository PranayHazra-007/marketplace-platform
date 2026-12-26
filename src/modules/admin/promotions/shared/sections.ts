import type { FilterSpec } from '../../customers/shared/UI';
import {
  benefitTypes,
  effectiveStatuses,
  fundingSources,
  type Benefit,
  type PromotionInput,
  type View,
} from './domain';

const dates: FilterSpec = { expiresFrom: 'date', expiresTo: 'date', from: 'date', to: 'date' };
const scope: FilterSpec = {
  seller: 'options',
  category: 'options',
  group: 'options',
  campaign: 'options',
  funding: fundingSources,
};
type Section = {
  title: string;
  singular: string;
  description: string;
  placeholder: string;
  filters: FilterSpec;
  /** Benefit types that this submodule can create. */
  types: readonly Benefit['type'][];
  /** What a new record starts with. */
  preset: Partial<PromotionInput>;
};
export const sections: Record<View, Section> = {
  coupons: {
    title: 'Coupons',
    singular: 'coupon',
    description:
      'Codes that customers enter at checkout. Usage is counted from real order redemptions.',
    placeholder: 'Code, name or campaign',
    filters: { type: benefitTypes, status: effectiveStatuses, ...scope, ...dates },
    types: ['Percentage', 'Fixed Amount', 'Tiered', 'Buy X Get Y', 'Free Shipping'],
    preset: { activation: 'Coupon' },
  },
  'automatic-discounts': {
    title: 'Automatic discounts',
    singular: 'automatic discount',
    description: 'Discounts without a code. They apply to every cart that qualifies.',
    placeholder: 'Name or campaign',
    filters: {
      type: ['Percentage', 'Fixed Amount', 'Tiered'],
      status: effectiveStatuses,
      ...scope,
      ...dates,
    },
    types: ['Percentage', 'Fixed Amount', 'Tiered'],
    preset: { activation: 'Automatic' },
  },
  'flash-sales': {
    title: 'Flash sales',
    singular: 'flash sale',
    description: 'Fixed sale prices for chosen SKUs, with a unit quota. The quota is not stock.',
    placeholder: 'Name, SKU or campaign',
    filters: {
      status: effectiveStatuses,
      seller: 'options',
      category: 'options',
      campaign: 'options',
      funding: fundingSources,
      ...dates,
    },
    types: ['Flash Sale'],
    preset: { activation: 'Automatic' },
  },
  bogo: {
    title: 'BOGO offers',
    singular: 'BOGO offer',
    description: 'Buy X Get Y. The reward units are the lowest-priced eligible units.',
    placeholder: 'Name or campaign',
    filters: { status: effectiveStatuses, ...scope, ...dates },
    types: ['Buy X Get Y'],
    preset: { activation: 'Automatic' },
  },
  'seller-promotions': {
    title: 'Seller promotions',
    singular: 'seller promotion',
    description:
      'Offers on the products of one seller. Offers submitted by a seller need approval.',
    placeholder: 'Seller, name or code',
    filters: {
      status: effectiveStatuses,
      approval: ['Pending', 'Approved', 'Rejected', 'Not required'],
      owner: ['Platform', 'Seller'],
      type: benefitTypes,
      seller: 'options',
      campaign: 'options',
      funding: fundingSources,
      ...dates,
    },
    types: ['Percentage', 'Fixed Amount', 'Buy X Get Y', 'Free Shipping'],
    preset: { owner: 'Seller', activation: 'Coupon', platformShare: 0 },
  },
  'customer-offers': {
    title: 'Customer group offers',
    singular: 'customer offer',
    description:
      'Offers for customer groups, segments, loyalty tiers, named customers and first orders.',
    placeholder: 'Name, code or campaign',
    filters: {
      status: effectiveStatuses,
      group: 'options',
      type: benefitTypes,
      campaign: 'options',
      funding: fundingSources,
      ...dates,
    },
    types: ['Percentage', 'Fixed Amount', 'Tiered', 'Free Shipping'],
    preset: { activation: 'Coupon' },
  },
  'free-shipping': {
    title: 'Free shipping offers',
    singular: 'free shipping offer',
    description: 'Lowers the customer shipping charge. The carrier cost does not change.',
    placeholder: 'Name, code or campaign',
    filters: { status: effectiveStatuses, ...scope, ...dates },
    types: ['Free Shipping'],
    preset: { activation: 'Automatic' },
  },
};
