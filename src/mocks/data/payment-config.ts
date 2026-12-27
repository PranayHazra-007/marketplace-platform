import type { Method } from '@/modules/customer/payment/model';
import { demoDeliveryPin } from '@/modules/customer/payment/model';
import type { Zone } from './product-details';
export const onlineMethods: Method[] = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Wallet',
];
export const demoZones: Zone[] = import.meta.env.DEV
  ? [{ pins: [demoDeliveryPin], days: [2, 4], charge: 0, cod: true }]
  : [];
