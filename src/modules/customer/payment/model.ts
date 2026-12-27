import type { PaymentMethod } from '@/modules/admin/dashboard/types';
import type { AddressInput } from '../checkout/model';
export type Method = PaymentMethod;
export type Outcome = 'success' | 'failed' | 'pending' | 'cancelled' | 'timeout' | 'insufficient';
export type Status =
  'processing' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'expired' | 'cod';
export type Attempt = {
  id: string;
  method: Method;
  status: Status;
  amount: number;
  currency: 'INR';
  created: number;
  updated: number;
  message?: string;
  orderId?: string;
  reconciliation?: string;
};
export type PaymentView = {
  id: string;
  checkoutId: string;
  amount: number;
  methods: Method[];
  attempt?: Attempt;
};
export type Confirmation = {
  id: string;
  created: string;
  status: string;
  payment: string;
  method: Method;
  reference: string;
  amount: number;
  address: AddressInput;
  groups: {
    store: string;
    subtotal: number;
    items: {
      name: string;
      variant: string;
      sku: string;
      quantity: number;
      image: string;
      total: number;
      delivery?: [number, number];
    }[];
  }[];
};
export const outcomeLabels: Record<Outcome, string> = {
  success: 'Success',
  failed: 'Declined',
  pending: 'Pending',
  cancelled: 'Cancelled',
  timeout: 'Timeout',
  insufficient: 'Insufficient test wallet funds',
};
export const demoDeliveryPin = '700091';
