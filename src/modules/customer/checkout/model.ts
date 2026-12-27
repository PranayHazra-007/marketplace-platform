import { z } from 'zod';
import type { CheckoutContext, Ref } from '../cart/model';
const field = z.string().trim().min(1, 'Required').max(120);
const optional = z.string().trim().max(120);
export const addressInput = z.object({
  recipient: field,
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+91)?[6-9][0-9]{9}$/, 'Enter a valid Indian mobile number'),
  label: field,
  type: z.enum(['Home', 'Work', 'Other']),
  line1: field,
  line2: optional,
  landmark: optional,
  city: field,
  district: field,
  state: field,
  pin: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'Enter a valid six-digit PIN'),
  country: z.literal('India'),
  defaultShipping: z.boolean(),
  defaultBilling: z.boolean(),
});
export type AddressInput = z.infer<typeof addressInput>;
export type SavedAddress = AddressInput & { id: string };
export const intentSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('cart') }),
  z.object({
    mode: z.literal('buy-now'),
    productId: field,
    variantId: field.optional(),
    quantity: z.int().min(1).max(100000),
  }),
]);
export type Intent = z.infer<typeof intentSchema>;
export type Selected = Ref & { id: string; seller: string; quantity: number };
export type Method = {
  id: string;
  label: string;
  charge: number;
  days: [number, number];
  cod: boolean;
};
export type Fulfillment = {
  id: string;
  seller: string;
  lineIds: string[];
  status: 'available' | 'unavailable' | 'unknown';
  methods: Method[];
};
export type Issue = {
  code: 'AUTH' | 'ADDRESS' | 'CART' | 'STOCK' | 'PRICE' | 'SHIPPING';
  message: string;
};
export type Session = {
  id: string;
  mode: Intent['mode'];
  version: number;
  created: number;
  updated: number;
  expires: number;
  address?: AddressInput;
  billing?: AddressInput;
  contactEmail: string;
  notes: string;
  selections: Record<string, string>;
  fulfillment: Fulfillment[];
  pricing?: CheckoutContext;
  shipping: number | null;
  issues: Issue[];
  priceDelta: number;
  refreshAt?: number;
  stage: 'address' | 'shipping' | 'review';
};
export type PaymentContext = {
  sessionId: string;
  version: number;
  mode: Intent['mode'];
  customer?: string;
  contactEmail: string;
  address: AddressInput;
  billing: AddressInput;
  notes: string;
  groups: CheckoutContext['groups'];
  fulfillment: Fulfillment[];
  selections: Record<string, string>;
  summary: CheckoutContext['summary'];
  methods: string[];
  currency: 'INR';
  validatedAt: number;
  provisional: true;
};
export const checkoutKey = 'storefront-checkout-v1';
export const sessionDuration = 45 * 60 * 1000;
export const sessionPath = '/checkout/session/';
export const addressFields: AddressInput = {
  recipient: '',
  phone: '',
  label: 'Home',
  type: 'Home',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  district: '',
  state: '',
  pin: '',
  country: 'India',
  defaultShipping: false,
  defaultBilling: false,
};
