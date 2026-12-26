import { emptyAddress } from '@/modules/admin/customers/shared/domain';
import type { Draft } from '@/modules/admin/orders/shared/domain';
import {
  emptyEligibility,
  type Benefit,
  type Eligibility,
  type PromotionInput,
} from '@/modules/admin/promotions/shared/domain';
import { daysAgo, now } from './clock';
import { commit } from './customer-actions';
import { readCustomers, saveCustomers } from './customers';
import { executeAll as executeOrders, transaction } from './order-actions';
import { buyer, catalog } from './order-catalog';
import { readOrders } from './order-store';
import { executePromotion } from './promotion-actions';

const phones = 'sku-el-1042';
const lamp = 'sku-hl-3021';
const tee = 'sku-ct-w-l';
const teeSmall = 'sku-ct-b-m';
const day = 86_400_000;

type Example = Partial<Omit<PromotionInput, 'eligibility' | 'benefit'>> & {
  name: string;
  benefit: Benefit;
  from: string;
  to: string;
  eligibility?: Partial<Eligibility>;
};
const save = ({ eligibility, ...p }: Example) =>
  executePromotion({
    action: 'promotion',
    data: {
      id: '',
      code: '',
      description: '',
      notes: 'Demonstration promotion',
      activation: p.code ? 'Coupon' : 'Automatic',
      owner: 'Platform',
      campaignId: '',
      currency: 'INR',
      minimumAmount: 0,
      minimumQuantity: 0,
      maximumQuantity: 0,
      priority: 100,
      timeZone: 'Asia/Kolkata',
      totalLimit: 0,
      customerLimit: 0,
      maximumUnits: 0,
      budget: 0,
      stacking: 'Combine',
      exclusiveGroup: '',
      platformShare: 10000,
      commission: 'Marketplace policy',
      status: 'Active',
      ...p,
      eligibility: { ...emptyEligibility, ...eligibility },
    },
  }).id;

/**
 * Creates example promotions, then uses them on real mock orders through the public order commands.
 * Every redemption therefore has an order behind it. Only the clock is moved back.
 */
export function seedPromotions() {
  transaction(() => {
    const ids = daysAgo(20, createPromotions);
    createRedemptions();
    executePromotion({ action: 'pause', id: ids.paused });
    executePromotion({ action: 'expire' });
  });
}
function createPromotions() {
  // One start instant, so an offer never ends milliseconds after its campaign.
  const start = Date.parse(now());
  const at = (days: number) => new Date(start + days * day).toISOString();
  const campaign = (name: string, code: string, from: number, to: number, budget: number) =>
    executePromotion({
      action: 'campaign',
      promotionIds: [],
      data: {
        id: '',
        name,
        code,
        description: 'Demonstration campaign',
        from: at(from),
        to: at(to),
        budget,
        sellerIds: [],
        categoryIds: [],
        banner: '',
        status: 'Active',
      },
    }).id;
  // The clock is 20 days back here, so day 20 is today.
  const festive = campaign('Festive Shopping Event', 'FESTIVE', -5, 50, 5000000);
  const electronics = campaign('Electronics Week', 'ELECTRONICS-WEEK', 5, 32, 2000000);
  const newYear = campaign('New Year Sale', 'NEW-YEAR', 24, 45, 3000000);
  const percentage = (rate: number, maximum = 0): Benefit => ({
    type: 'Percentage',
    rate: rate * 100,
    maximum,
  });
  save({
    name: 'Welcome offer',
    code: 'WELCOME10',
    description: '10% off the first order.',
    benefit: percentage(10, 30000),
    eligibility: { firstOrder: true },
    customerLimit: 1,
    totalLimit: 500,
    budget: 5000000,
    from: at(-10),
    to: at(200),
  });
  save({
    name: 'Save 500 on big orders',
    code: 'SAVE500',
    description: 'INR 500 off orders from INR 3,000.',
    benefit: { type: 'Fixed Amount', amount: 50000 },
    minimumAmount: 300000,
    customerLimit: 3,
    totalLimit: 200,
    budget: 110000,
    campaignId: festive,
    platformShare: 7500,
    from: at(0),
    to: at(45),
  });
  save({
    name: 'Free delivery',
    code: 'FREESHIP',
    description: 'Free shipping on orders from INR 999.',
    benefit: { type: 'Free Shipping', maximum: 10000, services: [] },
    minimumAmount: 99900,
    totalLimit: 1000,
    from: at(0),
    to: at(90),
  });
  save({
    name: 'VIP members',
    code: 'VIP20',
    benefit: percentage(20, 200000),
    eligibility: { groupIds: ['vip'] },
    customerLimit: 5,
    from: at(0),
    to: at(120),
  });
  save({
    name: 'Seller 15 on fashion',
    code: 'SELLER15',
    description: '15% off Urban Thread products.',
    benefit: percentage(15),
    eligibility: { sellerIds: ['seller-urban-thread'] },
    platformShare: 0,
    from: at(0),
    to: at(60),
  });
  save({
    name: 'Launch code',
    code: 'LAUNCH2',
    description: 'Limited to two uses.',
    benefit: { type: 'Fixed Amount', amount: 20000 },
    totalLimit: 2,
    from: at(0),
    to: at(60),
  });
  save({
    name: 'Autumn clearance',
    code: 'AUTUMN12',
    benefit: percentage(12),
    from: at(0),
    to: at(14),
  });
  save({
    name: 'New Year coupon',
    code: 'NEWYEAR25',
    benefit: percentage(25, 100000),
    campaignId: newYear,
    from: at(24.5),
    to: at(40),
  });
  const paused = save({
    name: 'Prepaid bonus',
    code: 'PREPAID5',
    benefit: percentage(5, 25000),
    eligibility: { methods: ['UPI', 'Credit Card', 'Debit Card', 'Net Banking'] },
    from: at(0),
    to: at(60),
  });
  save({
    name: 'Weekend draft',
    code: 'WEEKEND8',
    benefit: percentage(8),
    from: at(22),
    to: at(24),
    status: 'Draft',
  });
  save({
    name: 'Spend more, save more',
    description: '5%, 10% or 15% by order value.',
    benefit: {
      type: 'Tiered',
      basis: 'Order value',
      method: 'Whole eligible subtotal',
      tiers: [
        { from: 100000, rate: 500 },
        { from: 300000, rate: 1000 },
        { from: 500000, rate: 1500 },
      ],
      maximum: 100000,
    },
    exclusiveGroup: 'ORDER-VALUE',
    from: at(0),
    to: at(75),
  });
  save({
    name: 'Audio 10% off',
    benefit: percentage(10),
    eligibility: { categoryIds: ['cat-electronics'] },
    campaignId: electronics,
    platformShare: 5000,
    from: at(5),
    to: at(32),
  });
  save({
    name: 'High spenders 6%',
    benefit: percentage(6, 50000),
    eligibility: { segmentIds: ['segment-2'] },
    exclusiveGroup: 'ORDER-VALUE',
    from: at(0),
    to: at(90),
  });
  const flash = (name: string, from: number, to: number, quota: number) =>
    save({
      name,
      description: '30% off selected SKUs for a limited time.',
      benefit: {
        type: 'Flash Sale',
        items: [
          { skuId: tee, original: 149900, price: 104900, quota },
          { skuId: phones, original: 349900, price: 244900, quota },
        ],
        customerUnits: 2,
      },
      priority: 10,
      campaignId: festive,
      platformShare: 5000,
      from: at(from),
      to: at(to),
    });
  flash('FLASH30', 18, 22.5, 6);
  flash('FLASH30 encore', 27, 29, 10);
  save({
    name: 'BUY2GET1',
    description: 'Buy two T-shirts and get the cheapest one free.',
    benefit: {
      type: 'Buy X Get Y',
      buy: 2,
      get: 1,
      rewardProductIds: [],
      rewardSkuIds: [],
      reward: 'Free',
      value: 0,
      applications: 2,
    },
    eligibility: { categoryIds: ['cat-fashion'] },
    priority: 20,
    platformShare: 0,
    from: at(0),
    to: at(60),
  });
  save({
    name: 'Free delivery on lighting',
    benefit: { type: 'Free Shipping', maximum: 0, services: [] },
    eligibility: { categoryIds: ['cat-home-living'] },
    minimumAmount: 250000,
    from: at(0),
    to: at(60),
  });
  save({
    name: 'TechOrbit seller offer',
    code: 'TECH12',
    description: 'Submitted by the seller (simulated).',
    owner: 'Seller',
    benefit: percentage(12, 60000),
    eligibility: { sellerIds: ['seller-techorbit'] },
    platformShare: 0,
    budget: 1000000,
    from: at(15),
    to: at(50),
  });
  return { paused };
}
function createCustomers() {
  const people = [
    ['Ritika Sen', 'regular'],
    ['Karan Malik', 'vip'],
    ['Nandini Iyer', 'premium'],
  ];
  const ids = people.map(([name, group], i) => {
    const [firstName, lastName] = name.split(' ');
    return commit({
      action: 'profile',
      id: '',
      data: {
        firstName,
        lastName,
        email: 'promotions-demo-' + (i + 1) + '@example.test',
        phone: '900000930' + i,
        image: '',
        birth: '',
        gender: '',
        language: 'English',
        source: 'Admin',
        type: 'Individual',
        tags: 'Promotions demo',
        groups: [group],
        emailCheck: 'Verified',
        phoneCheck: 'Verified',
        status: 'Active',
        payment: 'UPI',
        channel: 'Email',
        emailAlerts: false,
        sms: false,
        consent: false,
        marketing: false,
      },
    }).id;
  });
  const state = readCustomers();
  for (const id of ids)
    state.addresses.push({
      ...emptyAddress,
      id: 'addr-' + id + '-promotions',
      customerId: id,
      line1: '8 Sample Avenue',
      recipient: state.customers[id].firstName + ' ' + state.customers[id].lastName,
      phone: state.customers[id].phone,
      city: 'Kolkata',
      district: 'Kolkata',
      state: 'West Bengal',
      pin: '700001',
      createdAt: now(),
      updatedAt: now(),
    });
  saveCustomers(state);
  return ids;
}
type Sale = {
  age: number;
  person: number;
  lines: [string, number][];
  coupon?: string;
  automatic?: boolean;
  confirm?: boolean;
  cancel?: number;
};
const sales: Sale[] = [
  { age: 18, person: 0, lines: [[lamp, 1]], coupon: 'WELCOME10' },
  { age: 15, person: 1, lines: [[teeSmall, 2]], coupon: 'VIP20' },
  { age: 12, person: 2, lines: [[lamp, 1]], coupon: 'LAUNCH2' },
  { age: 11, person: 0, lines: [[teeSmall, 1]], coupon: 'LAUNCH2' },
  { age: 9, person: 2, lines: [[tee, 1]], coupon: 'AUTUMN12' },
  { age: 8, person: 1, lines: [[phones, 1]], coupon: 'SAVE500' },
  { age: 6, person: 2, lines: [[teeSmall, 1]], coupon: 'FREESHIP' },
  { age: 5, person: 0, lines: [[teeSmall, 3]], automatic: true },
  { age: 4, person: 2, lines: [[teeSmall, 2]], coupon: 'SELLER15', cancel: 1 },
  { age: 3, person: 0, lines: [[phones, 1]], coupon: 'SAVE500' },
  { age: 2, person: 1, lines: [[lamp, 1]], coupon: 'FREESHIP', cancel: 1 },
  { age: 1, person: 2, lines: [[tee, 1]], automatic: true },
  { age: 1, person: 0, lines: [[lamp, 1]], coupon: 'FREESHIP', confirm: false, cancel: 1 },
  { age: 0, person: 1, lines: [[teeSmall, 1]], coupon: 'VIP20', confirm: false },
];
function createRedemptions() {
  const { settings } = readOrders();
  const people = createCustomers();
  const list = catalog();
  executeOrders((run, s) => {
    for (const sale of sales)
      daysAgo(sale.age, () => {
        const customerId = people[sale.person];
        const { snap } = buyer(customerId, settings);
        const draft: Draft = {
          token: crypto.randomUUID(),
          customerId,
          shippingId: snap.shipping[0].id,
          billingId: snap.billing[0].id,
          lines: sale.lines.map(([skuId, quantity]) => ({
            skuId,
            quantity,
            price: list.find((c) => c.skuId === skuId)!.price,
          })),
          discount: 0,
          shipping: 4900,
          method: 'UPI',
          simulation: 'Paid',
          customerNote: 'Promotions demonstration order',
          coupons: sale.coupon ? [sale.coupon] : [],
          automatic: !!sale.automatic,
        };
        const id = run({ action: 'create', draft });
        const o = s.orders.find((x) => x.id === id)!;
        o.by = 'Demo';
        if (sale.confirm !== false && !o.confirmed) run({ action: 'confirm', ids: [id] });
        if (!sale.cancel) return;
        const request = run({
          action: 'cancel',
          id,
          lines: [{ itemId: o.items[0].id, quantity: sale.cancel }],
          reason: 'Customer Changed Mind',
        });
        if (o.cancellations[0].status !== 'Completed') run({ action: 'approve', id: request });
      });
  });
}
