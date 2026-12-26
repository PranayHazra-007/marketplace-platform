import type { Category } from '@/modules/admin/categories/types';
import type { Item } from '@/modules/admin/orders/shared/domain';
import {
  reasons,
  refundModes,
  resolvePolicy,
  type Policy,
  type PolicySnapshot,
  type ReturnRequest,
  type Settings,
  type Store,
} from '@/modules/admin/returns-refunds/shared/domain';
import { deriveCategories, readCategories } from './categories';
import { customerData } from './customers';
import { historical } from './order-store';
import { hash } from './payment-reconcile';
import type { OrderRecord } from './purchases';
import { seedReturns } from './returns-demo';

// shortcut: one localStorage document per module. Move to a backend table before large volumes.
export const returnsKey = 'commerce-admin-returns-v1';
export const returnsVersion = () => localStorage.getItem(returnsKey) ?? '';
const stamp = '2026-01-01T00:00:00.000Z';

export function defaultPolicies(): Policy[] {
  const make = (p: Partial<Policy> & Pick<Policy, 'id' | 'name' | 'code'>): Policy => ({
    scope: 'Default',
    targetId: '',
    returnable: true,
    returnDays: 10,
    replacementDays: 10,
    exchange: true,
    reasons: [...reasons],
    evidence: false,
    inspection: true,
    reversePickup: true,
    refundShipping: false,
    methods: [...refundModes],
    restock: true,
    from: '2000-01-01',
    to: '',
    priority: 10,
    active: true,
    versions: [],
    createdAt: stamp,
    updatedAt: stamp,
    ...p,
  });
  return [
    make({ id: 'policy-default', name: 'Standard returns', code: 'STANDARD' }),
    make({
      id: 'policy-beauty',
      name: 'Beauty and personal care',
      code: 'BEAUTY-SEALED',
      scope: 'Category',
      targetId: 'cat-beauty-personal-care',
      returnDays: 5,
      replacementDays: 5,
      exchange: false,
      reasons: reasons.filter((r) => r !== 'Customer Changed Mind' && r !== 'Size or Fit Issue'),
      evidence: true,
      restock: false,
    }),
  ];
}
export const defaultSettings: Settings = {
  enabled: true,
  defaultPolicyId: 'policy-default',
  referenceFormat: 'RET-{SEQ}',
  partial: true,
  multipleItems: true,
  adminApproval: true,
  returnDays: 10,
  replacementDays: 10,
  reasons: [...reasons],
  exceptions: true,
  requireEvidence: false,
  reversePickup: true,
  defaultPartnerId: 'partner-marketplace',
  returnWarehouseId: 'warehouse-kolkata',
  maximumAttempts: 3,
  rescheduling: true,
  inspection: true,
  requireChecklist: true,
  rejectionEvidence: true,
  quarantineHeld: true,
  restock: true,
  replacements: true,
  inspectFirst: true,
  sameSku: true,
  exchange: true,
  reserveStock: true,
  refunds: true,
  refundApproval: true,
  defaultMode: 'Original payment method',
  partialRefunds: true,
  wallet: true,
  retryLimit: 3,
  processingDays: 5,
  commissionReversal: 'Proportional',
  responsibility: 'By reason',
  shippingResponsibility: 'By reason',
  postSettlement: true,
  latency: 100,
};
function initial(): Store {
  return {
    version: 1,
    seeded: false,
    sequence: 1000,
    revision: 0,
    returns: [],
    pickups: [],
    inspections: [],
    replacements: [],
    adjustments: [],
    disputes: [],
    gaps: [],
    policies: defaultPolicies(),
    activity: [],
    settings: defaultSettings,
  };
}
/** Reads the store without creating the examples. Order creation needs the policies only. */
export function storedReturns(): Store {
  const raw = returnsVersion();
  return raw ? (JSON.parse(raw) as Store) : initial();
}
export function readReturns(): Store {
  const s = storedReturns();
  if (s.seeded) return s;
  // The flag is saved first, so a failed or repeated seed never adds the examples twice.
  s.seeded = true;
  saveReturns(s);
  try {
    seedReturns();
  } catch (e) {
    console.warn('Return examples were not created.', e);
  }
  return storedReturns();
}
export function saveReturns(s: Store) {
  s.revision++;
  localStorage.setItem(returnsKey, JSON.stringify(s));
}

let tree: { raw: string | null; rows: Map<string, Category> } | undefined;
function categoryTree() {
  const raw = localStorage.getItem('commerce-admin-categories-v1');
  if (!tree || tree.raw !== raw)
    tree = { raw, rows: new Map(deriveCategories(readCategories()).map((c) => [c.id, c])) };
  return tree.rows;
}
/** The policy for one product on a date. Product return settings narrow it for new orders. */
export function policyFor(
  s: Store,
  item: Pick<Item, 'productId' | 'categoryId' | 'sellerId'>,
  at: string,
  product?: {
    returnEligible: boolean;
    returnDays: number;
    replacementEligible: boolean;
    replacementDays: number;
  },
): PolicySnapshot {
  // Nearest category first.
  const path = categoryTree().get(item.categoryId)?.path ?? [];
  const categoryIds = path.length ? path.map((c) => c.id).reverse() : [item.categoryId];
  const policy =
    resolvePolicy(s.policies, { ...item, categoryIds }, at, s.settings.defaultPolicyId) ??
    s.policies.find((p) => p.id === s.settings.defaultPolicyId)!;
  const { versions, createdAt, updatedAt, ...data } = policy as Policy;
  void versions;
  void createdAt;
  void updatedAt;
  const source = data.scope + ' policy ' + data.code;
  if (!product || data.scope === 'Product') return { ...data, source };
  return {
    ...data,
    returnable: data.returnable && product.returnEligible,
    returnDays: product.returnEligible ? product.returnDays : 0,
    replacementDays: product.replacementEligible ? product.replacementDays : 0,
    source: source + ' with the product return settings',
  };
}

/** Read-only view of a returned order that was generated before this module existed. */
function imported(r: OrderRecord): ReturnRequest {
  const o = historical(r);
  const [i] = o.items;
  const id = 'RET-' + r.id;
  const n = hash(id);
  const policy = { ...defaultPolicies()[0], source: 'Not recorded (imported)' };
  return {
    id,
    token: '',
    orderId: o.id,
    sellerOrderId: i.groupId,
    sellerId: i.sellerId,
    seller: i.seller,
    store: i.store,
    customerId: o.customerId,
    customer: o.customer,
    code: o.code,
    avatar: '',
    shipments: [o.id + '-F1'],
    items: [
      {
        itemId: i.id,
        productId: i.productId,
        skuId: i.skuId,
        sku: i.sku,
        name: i.name,
        variant: i.variant,
        image: i.image,
        index: i.index,
        category: i.category,
        categoryId: i.categoryId,
        delivered: i.quantity,
        previous: 0,
        requested: i.quantity,
        approved: i.quantity,
        collected: i.quantity,
        received: i.quantity,
        missing: 0,
        price: i.price,
        value: {
          gross: i.price * i.quantity,
          discount: i.discount,
          tax: i.tax,
          shipping: i.shipping,
          total: i.total,
          commission: i.commission,
        },
        inspection: null,
        dispositions: [],
        policy,
      },
    ],
    reason: reasons[n % reasons.length],
    description: 'Imported return. The reason is simulated.',
    notes: [],
    resolution: 'Refund',
    exchangeSkus: {},
    evidence: [],
    address: null,
    city: o.city,
    eligibility: null,
    exception: '',
    status: 'Completed',
    approval: 'Approved',
    decisions: [],
    withoutReturn: false,
    warehouseId: '',
    inboundId: '',
    requirementId: '',
    disposed: true,
    reviewer: 'Not recorded',
    origin: 'Imported',
    by: 'Demo migration',
    approvedAt: r.date,
    completedAt: r.date,
    createdAt: r.date,
    updatedAt: r.date,
  };
}
let cache: { rows: OrderRecord[]; list: ReturnRequest[] } | undefined;
/** Managed returns first, then the imported ones, newest first. */
export function allReturns(s: Store): ReturnRequest[] {
  const { orders } = customerData();
  if (cache?.rows !== orders)
    cache = {
      rows: orders,
      list: orders
        .filter((r) => !r.managed && r.status === 'Returned')
        .map(imported)
        .reverse(),
    };
  return [...s.returns.slice().reverse(), ...cache.list];
}
