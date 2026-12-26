import { address, money, sum } from '../../orders/shared/domain';
import { when } from '../../payments/shared/format';
import type { DocumentContent } from './document-html';
import { weight, type Pickup, type Rto, type Shipment } from './domain';

const item = (t: Shipment) =>
  t.items.map((i) => [
    i.sku,
    i.name + (i.variant ? ' · ' + i.variant : ''),
    String(i.quantity),
    i.packageId || '—',
  ]);
const lines = { head: ['SKU', 'Item', 'Quantity', 'Package'] };
export const shipmentDocuments = [
  'Shipping label',
  'Package labels',
  'Packing slip',
  'Delivery confirmation',
] as const;
export function shipmentDocument(kind: string, t: Shipment): DocumentContent {
  const parties: [string, string][] = [
    ['From', t.pickupAddress],
    ['To', t.address ? address(t.address) : t.city],
  ];
  const facts: [string, string][] = [
    ['Order', t.orderId],
    ['Partner', t.partner],
    ['Service', t.service],
    ['Payment', t.method === 'Cash on Delivery' ? 'Cash on Delivery' : 'Prepaid'],
  ];
  const code = t.awb || t.id;
  if (kind === 'Package labels')
    return {
      title: 'Package labels',
      sections: t.packages.map((p, i) => ({
        code: p.id,
        facts: [
          ...parties,
          ['Package', i + 1 + ' of ' + t.packages.length],
          ['Weight', weight(p.grams)],
          ['Size', p.length + ' × ' + p.width + ' × ' + p.height + ' cm'],
          ['Handling', p.fragile ? 'FRAGILE' : 'Standard'],
        ],
      })),
    };
  if (kind === 'Packing slip')
    return {
      title: 'Packing slip',
      sections: [{ code: t.id, facts: [...parties, ...facts], table: { ...lines, rows: item(t) } }],
    };
  if (kind === 'Delivery confirmation')
    return {
      title: 'Delivery confirmation',
      sections: [
        {
          code,
          facts: [
            ...facts,
            ['Status', t.status],
            ['Delivered', t.deliveredAt ? when(t.deliveredAt) : 'Not delivered'],
            ['Proof', t.proof ? t.proof.method : 'Not recorded'],
            ['Recipient', t.proof?.recipient ?? 'Not recorded'],
          ],
          table: { ...lines, rows: item(t) },
        },
      ],
    };
  return {
    title: 'Shipping label',
    sections: [
      {
        code,
        facts: [
          ...parties,
          ...facts,
          ['Tracking', t.tracking || 'Not generated'],
          ['Packages', String(t.packages.length || 'Not recorded')],
          ['Weight', t.quote ? weight(t.quote.actual) : 'Not recorded'],
        ],
      },
    ],
  };
}
export const manifest = (p: Pickup, shipments: Shipment[]): DocumentContent => ({
  title: 'Pickup manifest',
  sections: [
    {
      code: p.id,
      facts: [
        ['Pickup address', p.address],
        ['Partner', p.partner],
        ['Date and window', p.date + ', ' + p.window],
        ['Collector', p.collector || 'Not assigned'],
        ['Packages', String(p.packages)],
      ],
      table: {
        head: ['Shipment', 'AWB', 'Packages', 'Destination'],
        rows: shipments.map((t) => [t.id, t.awb, String(t.packages.length), t.city]),
      },
    },
  ],
});
export const receipt = (r: Rto): DocumentContent => ({
  title: 'RTO receipt',
  sections: [
    {
      code: r.id,
      facts: [
        ['Shipment', r.shipmentId],
        ['Return warehouse', r.warehouse],
        ['Received', r.receivedAt ? when(r.receivedAt) : 'Not received'],
        ['Return cost', money(r.cost)],
        ['Units expected', String(sum(r.items, (i) => i.expected))],
        ['Discrepancy', r.discrepancy || 'None'],
      ],
      table: {
        head: ['SKU', 'Item', 'Received', 'Accepted', 'Damaged', 'Missing'],
        rows: r.items.map((i) => [
          i.sku,
          i.name,
          ...[i.received, i.accepted, i.damaged, i.missing].map(String),
        ]),
      },
    },
  ],
});
