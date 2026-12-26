import {
  orderStatuses,
  paymentMethods,
  type Order,
  type PaymentMethod,
} from '@/modules/admin/dashboard/types';
import { products, sellers, firstNames, lastNames, cities } from './catalog';
export type OrderRecord = Order & {
  productIndex: number;
  customerId: number | string;
  managed?: boolean;
  newCustomer: boolean;
  gross: number;
  fee: number;
  refund: number;
  /** Returned units of a managed order. Part of the order can come back. */
  returnedUnits?: number;
};

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const paymentWeights = [46, 17, 12, 15, 6, 4];
const statusWeights = [6, 5, 6, 5, 8, 6, 59, 3, 2];
const productWeights = [17, 14, 13, 9, 10, 12, 13, 6, 6];
function weightedIndex(random: number, weights: number[]) {
  let remaining = random * 100;
  return weights.findIndex((weight) => (remaining -= weight) < 0);
}

export function createOrders(day: number, date: string): OrderRecord[] {
  const random = randomSource(day * 353);
  const season = Math.sin(day * 0.067) * 12 + Math.sin(day * 0.61) * 8;
  const count = Math.round(53 + season + random() * 20 + Math.max(0, (day - 20_000) / 55));
  return Array.from({ length: count }, (_, index) => {
    const productIndex = weightedIndex(random(), productWeights);
    const product = products[productIndex];
    const seller = sellers[productIndex];
    const status = orderStatuses[weightedIndex(random(), statusWeights)];
    const paymentMethod: PaymentMethod = paymentMethods[weightedIndex(random(), paymentWeights)];
    const quantity = random() < 0.82 ? 1 : 2 + Math.floor(random() * 2);
    const total = quantity * product.price;
    const gross = status === 'Cancelled' ? 0 : total;
    const refund = status === 'Returned' ? total : 0;
    const newCustomer = random() < 0.38;
    const customerId = newCustomer ? day * 200 + index : Math.floor(random() * 2200);
    const paymentStatus =
      status === 'Returned'
        ? 'Refunded'
        : status === 'Cancelled' || (paymentMethod === 'Cash on Delivery' && status !== 'Delivered')
          ? 'Awaiting payment'
          : 'Paid';
    return {
      id: 'ORD-' + (day * 1000 + index).toString(36).toUpperCase(),
      customer:
        firstNames[customerId % firstNames.length] +
        ' ' +
        lastNames[Math.floor(customerId / firstNames.length) % lastNames.length],
      seller: seller.name,
      store: seller.store,
      date,
      total,
      paymentMethod,
      paymentStatus,
      status,
      product: product.name,
      quantity,
      city: cities[Math.floor(random() * cities.length)],
      productIndex,
      customerId,
      newCustomer,
      gross,
      refund,
      fee: Math.round((gross - refund) * (0.09 + productIndex * 0.004)),
    };
  });
}
