import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import type { EventType } from '@/modules/admin/notifications/constants';
import type {
  Announcement,
  AudienceSegment,
  AutomatedNotificationRule,
  Notification,
  NotificationChannel,
  NotificationCategory,
  NotificationPriority,
  NotificationPurpose,
  NotificationStore,
  NotificationTemplate,
  PreferenceSet,
} from '@/modules/admin/notifications/types';
import { emptyContent } from '@/modules/admin/notifications/utils/render';
import { daysAgo, now } from './clock';
import { allEvents } from './notif-events';
import {
  applyRule,
  dispatchNow,
  makeSchedule,
  move,
  note,
  retryDelivery,
  retryable,
  runKey,
  testRule,
} from './notif-engine';
import { currentAdmin, people, preferenceOf } from './notif-people';
import { readShipping } from './shipping-store';
import { saveNotifications, storedNotifications } from './notif-store';

const stamp = '2026-01-01T00:00:00.000Z';
const by = 'Super Admin';
type TemplateDef = [
  key: string,
  name: string,
  tcat: string,
  event: EventType,
  category: NotificationCategory,
  purpose: NotificationPurpose,
  channels: NotificationChannel[],
  subject: string,
  title: string,
  body: string,
];
const tx: NotificationChannel[] = ['In-App', 'Email', 'Push', 'SMS'];
const tm: NotificationChannel[] = ['In-App', 'Email', 'Push'];
const templates: TemplateDef[] = [
  [
    'order.confirmed',
    'Order confirmation',
    'Order confirmation',
    'Order confirmed',
    'Order Updates',
    'Transactional',
    tx,
    'Your order {{orderId}} is confirmed',
    'Order confirmed',
    'Hi {{customerName}}, your order {{orderId}} of {{orderTotal}} is confirmed. Thank you for shopping on {{platformName}}.',
  ],
  [
    'order.cancelled',
    'Order cancellation',
    'Order cancellation',
    'Order cancelled',
    'Order Updates',
    'Transactional',
    tx,
    'Order {{orderId}} was cancelled',
    'Order cancelled',
    'Hi {{customerName}}, order {{orderId}} was cancelled. Any refund follows the refund policy. Questions: {{supportEmail}}.',
  ],
  [
    'payment.success',
    'Payment success',
    'Payment success',
    'Payment successful',
    'Payment Updates',
    'Transactional',
    tx,
    'Payment received for {{orderId}}',
    'Payment received',
    'Hi {{customerName}}, we received {{paymentAmount}} for order {{orderId}} (reference {{paymentId}}).',
  ],
  [
    'payment.failed',
    'Payment failure',
    'Payment failure',
    'Payment failed',
    'Payment Updates',
    'Transactional',
    tx,
    'Payment failed for {{orderId}}',
    'Payment failed',
    'Hi {{customerName}}, the payment of {{paymentAmount}} for order {{orderId}} did not go through. Please try again.',
  ],
  [
    'shipping.shipped',
    'Shipping confirmation',
    'Shipping confirmation',
    'Order shipped',
    'Shipping Updates',
    'Transactional',
    tx,
    'Order {{orderId}} is on its way',
    'Order shipped',
    'Hi {{customerName}}, order {{orderId}} shipped. Tracking number {{trackingNumber}}. Expected by {{estimatedDeliveryDate}}.',
  ],
  [
    'shipping.delivered',
    'Delivery confirmation',
    'Delivery confirmation',
    'Order delivered',
    'Shipping Updates',
    'Transactional',
    tx,
    'Order {{orderId}} was delivered',
    'Delivered',
    'Hi {{customerName}}, order {{orderId}} was delivered. We hope you like it.',
  ],
  [
    'refund.processed',
    'Refund processed',
    'Refund processed',
    'Refund processed',
    'Return and Refund Updates',
    'Transactional',
    tx,
    'Refund of {{refundAmount}} processed',
    'Refund processed',
    'Hi {{customerName}}, a refund of {{refundAmount}} for order {{orderId}} was processed.',
  ],
  [
    'seller.registered',
    'Seller registration',
    'Seller registration',
    'Seller registered',
    'Seller Management',
    'Operational',
    ['In-App', 'Email'],
    'Welcome to {{platformName}}, {{sellerName}}',
    'Registration received',
    'Hi {{sellerName}}, we received your seller application. A reviewer will contact you at {{supportEmail}} if more is needed.',
  ],
  [
    'seller.approved',
    'Seller approval',
    'Seller approval',
    'Seller approved',
    'Seller Management',
    'Operational',
    ['In-App', 'Email', 'SMS'],
    '{{sellerName}} is approved',
    'You are approved',
    'Hi {{sellerName}}, your store is approved. You can now list products on {{platformName}}.',
  ],
  [
    'product.approved',
    'Product approval',
    'Product approval',
    'Product approved',
    'Product Approval',
    'Operational',
    ['In-App', 'Email'],
    '{{productName}} is approved',
    'Product approved',
    'Hi {{sellerName}}, {{productName}} passed review and can be published.',
  ],
  [
    'stock.low',
    'Low stock warning',
    'Low stock warning',
    'Product stock below threshold',
    'Inventory Alerts',
    'Operational',
    tm,
    'Low stock: {{productName}}',
    'Low stock',
    'Hi {{sellerName}}, only {{stockQuantity}} units of {{productName}} are left.',
  ],
  [
    'ticket.created',
    'Support ticket created',
    'Support ticket created',
    'Support ticket created',
    'Customer Support',
    'Transactional',
    ['In-App', 'Email', 'SMS'],
    'We received ticket {{ticketId}}',
    'Ticket {{ticketId}} received',
    'Hi {{customerName}}, your support ticket {{ticketId}} was created. We will reply soon.',
  ],
  [
    'ticket.reply',
    'Support ticket reply',
    'Support ticket reply',
    'New ticket reply',
    'Customer Support',
    'Transactional',
    tm,
    'New reply on {{ticketId}}',
    'New reply',
    'Hi {{customerName}}, there is a new reply on ticket {{ticketId}}.',
  ],
  [
    'promo.coupon',
    'Promotional offer',
    'Promotional offers',
    'Coupon activated',
    'Promotions and Offers',
    'Promotional',
    ['In-App', 'Email', 'Push', 'WhatsApp'],
    'Use {{couponCode}} on your next order',
    'A new offer',
    'Use code {{couponCode}} at checkout on {{platformName}}. Offer ends soon.',
  ],
  [
    'system.sla',
    'SLA breach alert',
    'System alerts',
    'SLA breached',
    'System Alerts',
    'System',
    ['In-App', 'Email'],
    'SLA breached for {{ticketId}}',
    'SLA breached',
    'Ticket {{ticketId}} is past its resolution time. Please take action.',
  ],
  [
    'order.created',
    'Order received',
    'Order confirmation',
    'Order created',
    'Order Updates',
    'Transactional',
    tm,
    'We received order {{orderId}}',
    'Order received',
    'Hi {{customerName}}, we received order {{orderId}} of {{orderTotal}}.',
  ],
  [
    'agent.assigned',
    'Delivery agent assigned',
    'Shipping confirmation',
    'Delivery agent assigned',
    'Delivery Assignment',
    'Operational',
    tm,
    '{{deliveryAgentName}} will deliver {{orderId}}',
    'Agent assigned',
    'Hi {{customerName}}, {{deliveryAgentName}} was assigned to deliver order {{orderId}}.',
  ],
  [
    'shipping.out',
    'Out for delivery',
    'Shipping confirmation',
    'Order out for delivery',
    'Shipping Updates',
    'Transactional',
    tx,
    'Order {{orderId}} is out for delivery',
    'Out for delivery',
    'Hi {{customerName}}, order {{orderId}} is out for delivery with {{deliveryAgentName}}.',
  ],
  [
    'shipping.failed',
    'Delivery failed',
    'Delivery confirmation',
    'Delivery failed',
    'Shipping Updates',
    'Transactional',
    tx,
    'Delivery attempt failed for {{orderId}}',
    'Delivery failed',
    'Hi {{customerName}}, we could not deliver order {{orderId}}. We will try again.',
  ],
  [
    'return.requested',
    'Return requested',
    'Refund processed',
    'Return requested',
    'Return and Refund Updates',
    'Transactional',
    tm,
    'Return requested for {{orderId}}',
    'Return requested',
    'Hi {{customerName}}, we received your return request for {{productName}}.',
  ],
  [
    'return.approved',
    'Return approved',
    'Refund processed',
    'Return approved',
    'Return and Refund Updates',
    'Transactional',
    tm,
    'Return approved for {{orderId}}',
    'Return approved',
    'Hi {{customerName}}, your return of {{productName}} was approved.',
  ],
  [
    'return.rejected',
    'Return rejected',
    'Refund processed',
    'Return rejected',
    'Return and Refund Updates',
    'Transactional',
    tm,
    'Return update for {{orderId}}',
    'Return not approved',
    'Hi {{customerName}}, your return of {{productName}} could not be approved. Contact {{supportEmail}}.',
  ],
  [
    'ticket.escalated',
    'Ticket escalated',
    'System alerts',
    'Ticket escalated',
    'Customer Support',
    'Operational',
    ['In-App', 'Email'],
    'Ticket {{ticketId}} was escalated',
    'Escalation',
    'Ticket {{ticketId}} was escalated and needs attention.',
  ],
  [
    'ticket.resolved',
    'Ticket resolved',
    'Support ticket reply',
    'Ticket resolved',
    'Customer Support',
    'Transactional',
    tm,
    'Ticket {{ticketId}} is resolved',
    'Ticket resolved',
    'Hi {{customerName}}, ticket {{ticketId}} was marked resolved.',
  ],
  [
    'stock.out',
    'Out of stock',
    'Low stock warning',
    'Product out of stock',
    'Inventory Alerts',
    'Operational',
    tm,
    '{{productName}} is out of stock',
    'Out of stock',
    'Hi {{sellerName}}, {{productName}} is out of stock.',
  ],
  [
    'product.rejected',
    'Product rejected',
    'Product approval',
    'Product rejected',
    'Product Approval',
    'Operational',
    ['In-App', 'Email'],
    '{{productName}} needs changes',
    'Product not approved',
    'Hi {{sellerName}}, {{productName}} was not approved. Open the product to see the reason.',
  ],
  [
    'seller.rejected',
    'Seller rejected',
    'Seller registration',
    'Seller rejected',
    'Seller Management',
    'Operational',
    ['In-App', 'Email'],
    'Your application update',
    'Application update',
    'Hi {{sellerName}}, we could not approve your application. Contact {{supportEmail}} for details.',
  ],
  [
    'account.suspended',
    'Account suspended',
    'System alerts',
    'Account suspended',
    'Account and Security',
    'Security',
    ['In-App', 'Email', 'SMS'],
    'Your account was suspended',
    'Account suspended',
    'Hi {{sellerName}}, your account was suspended. Contact {{supportEmail}}.',
  ],
  [
    'payment.pending',
    'Payment pending',
    'Payment failure',
    'Payment pending',
    'Payment Updates',
    'Transactional',
    tm,
    'Payment pending for {{orderId}}',
    'Payment pending',
    'Hi {{customerName}}, the payment of {{paymentAmount}} for {{orderId}} is still pending.',
  ],
  [
    'ticket.assigned',
    'Ticket assigned',
    'Support ticket created',
    'Support ticket assigned',
    'Customer Support',
    'Transactional',
    tm,
    'An agent took ticket {{ticketId}}',
    'Ticket assigned',
    'Hi {{customerName}}, an agent is now working on ticket {{ticketId}}.',
  ],
];
const html = (title: string, body: string) =>
  '<h2>' + title + '</h2><p>' + body + '</p><p>Thanks,<br>{{platformName}}</p>';
const [ago30] = [shiftDay(todayKey(), -30)];

const segDefs: [
  string,
  string,
  AudienceSegment['recipientType'],
  AudienceSegment['type'],
  { field: string; op: '=' | '>=' | 'contains' | '<'; value: string }[],
][] = [
  [
    'Active customers',
    'Customers with an active account.',
    'Customer',
    'Dynamic',
    [{ field: 'status', op: '=', value: 'Active' }],
  ],
  [
    'High spenders',
    'Customers who spent at least ₹5,000.',
    'Customer',
    'Dynamic',
    [{ field: 'spending', op: '>=', value: '5000' }],
  ],
  [
    'Repeat buyers',
    'Customers with two or more orders.',
    'Customer',
    'Dynamic',
    [{ field: 'orders', op: '>=', value: '2' }],
  ],
  [
    'New customers (30 days)',
    'Registered in the last 30 days.',
    'Customer',
    'Dynamic',
    [{ field: 'registered', op: '>=', value: ago30 }],
  ],
  [
    'Kolkata customers',
    'Customers in Kolkata.',
    'Customer',
    'Dynamic',
    [{ field: 'city', op: 'contains', value: 'Kolkata' }],
  ],
  [
    'Marketing opted in',
    'Customers who accept marketing messages.',
    'Customer',
    'Dynamic',
    [
      { field: 'marketing', op: '=', value: 'Opted in' },
      { field: 'status', op: '=', value: 'Active' },
    ],
  ],
  [
    'Customers with orders',
    'Customers who bought at least once.',
    'Customer',
    'Dynamic',
    [{ field: 'orders', op: '>=', value: '1' }],
  ],
  ['Handpicked customers', 'A fixed list for pilot messages.', 'Customer', 'Static', []],
  [
    'Approved sellers',
    'Sellers whose application was approved.',
    'Seller',
    'Dynamic',
    [{ field: 'approval', op: '=', value: 'approved' }],
  ],
  [
    'Sellers with products',
    'Sellers with three or more products.',
    'Seller',
    'Dynamic',
    [{ field: 'products', op: '>=', value: '3' }],
  ],
  [
    'Kolkata sellers',
    'Sellers located in Kolkata.',
    'Seller',
    'Dynamic',
    [{ field: 'city', op: 'contains', value: 'Kolkata' }],
  ],
  [
    'Available delivery agents',
    'Agents who are on duty.',
    'Delivery Agent',
    'Dynamic',
    [{ field: 'status', op: '=', value: 'Available' }],
  ],
  [
    'Kolkata zone agents',
    'Agents of the Kolkata zone.',
    'Delivery Agent',
    'Dynamic',
    [{ field: 'zone', op: 'contains', value: 'kolkata' }],
  ],
  [
    'Operations team',
    'Admins of the operations team.',
    'Admin',
    'Dynamic',
    [{ field: 'team', op: '=', value: 'Operations' }],
  ],
  [
    'Active admins',
    'Admins with an active account.',
    'Admin',
    'Dynamic',
    [{ field: 'status', op: '=', value: 'Active' }],
  ],
];
// key of template → [name, resolution, recipient type, channels override, delay, cooldown, conditions]
type RuleDef = [
  string,
  string,
  string,
  AutomatedNotificationRule['resolution'],
  AutomatedNotificationRule['recipientType'],
  NotificationChannel[],
  NotificationPriority,
  number,
  number,
  AutomatedNotificationRule['conditions'],
];
const cust = 'Customer of the event';
const rules: RuleDef[] = [
  [
    'Confirm orders to customers',
    'order.confirmed',
    'Tell the customer that an order is confirmed.',
    cust,
    'Customer',
    ['In-App', 'Email', 'Push'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Acknowledge new orders',
    'order.created',
    'A first message when an order is created.',
    cust,
    'Customer',
    ['In-App', 'Push'],
    'Low',
    0,
    0,
    [],
  ],
  [
    'Order cancelled',
    'order.cancelled',
    'Tell the customer about a cancellation.',
    cust,
    'Customer',
    ['In-App', 'Email', 'SMS'],
    'High',
    0,
    0,
    [],
  ],
  [
    'Payment received',
    'payment.success',
    'Payment receipts.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Large payment received',
    'payment.success',
    'Extra SMS for payments of ₹5,000 or more.',
    cust,
    'Customer',
    ['SMS'],
    'High',
    0,
    0,
    [{ field: 'paymentAmount', op: '>=', value: '5000' }],
  ],
  [
    'Payment failed',
    'payment.failed',
    'Ask the customer to retry.',
    cust,
    'Customer',
    ['In-App', 'Email', 'SMS'],
    'High',
    0,
    60,
    [],
  ],
  [
    'Payment pending reminder',
    'payment.pending',
    'Reminder after a delay.',
    cust,
    'Customer',
    ['In-App', 'Push'],
    'Normal',
    30,
    120,
    [],
  ],
  [
    'Order shipped',
    'shipping.shipped',
    'Tracking details.',
    cust,
    'Customer',
    ['In-App', 'Email', 'Push'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Agent assigned',
    'agent.assigned',
    'Name the delivery agent.',
    cust,
    'Customer',
    ['In-App', 'Push'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Out for delivery',
    'shipping.out',
    'Same-day heads-up.',
    cust,
    'Customer',
    ['In-App', 'Push', 'SMS'],
    'High',
    0,
    0,
    [],
  ],
  [
    'Order delivered',
    'shipping.delivered',
    'Delivery confirmation.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Delivery failed',
    'shipping.failed',
    'Apologise and promise a new attempt.',
    cust,
    'Customer',
    ['In-App', 'SMS', 'Push'],
    'Urgent',
    0,
    0,
    [],
  ],
  [
    'Return requested',
    'return.requested',
    'Acknowledge a return request.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Return approved',
    'return.approved',
    'Tell the customer what happens next.',
    cust,
    'Customer',
    ['In-App', 'Email', 'Push'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Return rejected',
    'return.rejected',
    'Explain a rejection.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'High',
    0,
    0,
    [],
  ],
  [
    'Refund processed',
    'refund.processed',
    'Refund receipts.',
    cust,
    'Customer',
    ['In-App', 'Email', 'SMS'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Ticket created',
    'ticket.created',
    'Receipt for a support ticket.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Ticket reply',
    'ticket.reply',
    'New reply alert.',
    cust,
    'Customer',
    ['In-App', 'Push'],
    'Normal',
    0,
    15,
    [],
  ],
  [
    'Ticket resolved',
    'ticket.resolved',
    'Resolution notice.',
    cust,
    'Customer',
    ['In-App', 'Email'],
    'Low',
    0,
    0,
    [],
  ],
  [
    'Low stock warning',
    'stock.low',
    'Warn the seller early.',
    'Seller of the event',
    'Seller',
    ['In-App', 'Email'],
    'High',
    0,
    1440,
    [],
  ],
  [
    'Out of stock',
    'stock.out',
    'Tell the seller a product sold out.',
    'Seller of the event',
    'Seller',
    ['In-App', 'Email', 'Push'],
    'High',
    0,
    1440,
    [],
  ],
  [
    'Product approved',
    'product.approved',
    'Approval notice for sellers.',
    'Seller of the event',
    'Seller',
    ['In-App', 'Email'],
    'Normal',
    0,
    0,
    [],
  ],
  [
    'Seller approved',
    'seller.approved',
    'Welcome an approved seller.',
    'Seller of the event',
    'Seller',
    ['In-App', 'Email', 'SMS'],
    'High',
    0,
    0,
    [],
  ],
  [
    'SLA breach alert',
    'system.sla',
    'Alert administrators.',
    'All admin users',
    'Admin',
    ['In-App', 'Email'],
    'Urgent',
    0,
    240,
    [],
  ],
  [
    'Ticket escalation alert',
    'ticket.escalated',
    'Alert administrators.',
    'All admin users',
    'Admin',
    ['In-App'],
    'High',
    0,
    0,
    [],
  ],
];
const library: [
  string,
  NotificationCategory,
  NotificationPurpose,
  NotificationChannel[],
  string,
  string,
][] = [
  [
    'Weekend sale starts today',
    'Promotions and Offers',
    'Promotional',
    ['Email', 'Push', 'In-App'],
    'Weekend sale',
    'Up to 30% off on selected products this weekend only.',
  ],
  [
    'New seller dashboard features',
    'Platform Announcements',
    'Operational',
    ['In-App', 'Email'],
    'Feature update',
    'The seller dashboard now shows daily sales and stock alerts.',
  ],
  [
    'Scheduled maintenance tonight',
    'System Alerts',
    'System',
    ['In-App', 'Email', 'SMS'],
    'Maintenance',
    'The platform will be read-only from 2:00 to 3:00 AM.',
  ],
  [
    'Update your delivery address',
    'Account and Security',
    'Security',
    ['In-App', 'SMS'],
    'Account notice',
    'Please review the addresses on your account.',
  ],
  [
    'Festive offers for members',
    'Promotions and Offers',
    'Promotional',
    ['WhatsApp', 'Email'],
    'Festive offers',
    'Members get free shipping on orders above ₹999.',
  ],
  [
    'Return policy update',
    'Return and Refund Updates',
    'Operational',
    ['In-App', 'Email'],
    'Policy update',
    'The return window for fashion items is now 15 days.',
  ],
  [
    'Warehouse cut-off time changed',
    'Warehouse Alerts',
    'Operational',
    ['In-App', 'Email'],
    'Cut-off change',
    'The dispatch cut-off moves to 4:00 PM from Monday.',
  ],
  [
    'Please review your recent purchase',
    'Reviews and Ratings',
    'Operational',
    ['In-App', 'Push'],
    'Review reminder',
    'Tell other shoppers about your recent order.',
  ],
  [
    'Delivery assignments for today',
    'Delivery Assignment',
    'Operational',
    ['In-App', 'SMS', 'Push'],
    'Daily routes',
    "Today's routes are ready in the delivery planner.",
  ],
  [
    'Catalogue quality checklist',
    'Product Approval',
    'Operational',
    ['In-App', 'Email'],
    'Catalogue tips',
    'Add three photos and a clear description to each product.',
  ],
  [
    'Security tip: protect your account',
    'Account and Security',
    'Security',
    ['Email', 'In-App'],
    'Security tip',
    'Never share your one-time code with anyone.',
  ],
  [
    'Customer support hours extended',
    'Customer Support',
    'Operational',
    ['In-App', 'Email'],
    'Support hours',
    'Support is now open from 8 AM to 10 PM every day.',
  ],
  [
    'Low stock review for the week',
    'Inventory Alerts',
    'Operational',
    ['In-App', 'Email'],
    'Stock review',
    'Check the products that are close to their reorder level.',
  ],
  [
    'Payment methods update',
    'Payment Updates',
    'Transactional',
    ['In-App', 'Email'],
    'Payment methods',
    'Wallet payments are now available at checkout.',
  ],
  [
    'Shipping rates change',
    'Shipping Updates',
    'Operational',
    ['In-App', 'Email'],
    'Shipping rates',
    'Regional shipping rates change from the first of the month.',
  ],
  [
    'Flash sale in two hours',
    'Promotions and Offers',
    'Promotional',
    ['Push', 'SMS', 'In-App'],
    'Flash sale',
    'A two-hour flash sale starts at 6 PM.',
  ],
];

/** Turns the seeded recipients into the mix of audiences that the example notifications use. */
function audiences(s: NotificationStore) {
  const customers = [...people('Customer')]
    .filter((c) => c.attrs.status === 'Active')
    .slice(0, 60)
    .map((c) => c.id);
  const sellers = [...people('Seller')].filter((c) => c.attrs.status === 'active').map((c) => c.id);
  const seg = (name: string) => s.segments.find((g) => g.name === name)?.id ?? '';
  const spec = (
    mode: Notification['audience']['mode'],
    more: Partial<Notification['audience']> = {},
  ): Notification['audience'] => ({
    mode,
    ids: [],
    segmentId: '',
    recipientType: 'Customer',
    conditions: [],
    ...more,
  });
  return [
    spec('Specific customers', { ids: customers.slice(0, 6) }),
    spec('Specific customers', { ids: customers.slice(6, 14) }),
    spec('All customers'),
    spec('All sellers'),
    spec('All admin users'),
    spec('Audience segment', { segmentId: seg('Active customers') }),
    spec('Audience segment', { segmentId: seg('Marketing opted in') }),
    spec('Audience segment', { segmentId: seg('Repeat buyers') }),
    spec('Audience segment', { segmentId: seg('Approved sellers') }),
    spec('Custom filters', {
      recipientType: 'Customer',
      conditions: [{ field: 'city', op: 'contains', value: 'Kolkata' }],
    }),
    spec('Specific sellers', { ids: sellers.slice(0, 4) }),
    spec('All delivery agents'),
    spec('All eligible users'),
    spec('Specific customers', { ids: customers.slice(14, 24) }),
  ];
}
function newNotification(
  s: NotificationStore,
  n: Partial<Notification> &
    Pick<Notification, 'title' | 'category' | 'purpose' | 'audience' | 'channels' | 'content'>,
): Notification {
  const row: Notification = {
    id: 'NTF-' + ++s.sequence,
    description: 'Demonstration notification.',
    priority: 'Normal',
    tags: ['demo'],
    templateId: '',
    templateVersion: 0,
    status: 'Draft',
    source: 'Manual',
    ruleId: '',
    eventId: '',
    announcementId: '',
    schedule: null,
    snapshot: null,
    createdBy: by,
    createdAt: now(),
    updatedAt: now(),
    sentAt: '',
    archivedFrom: '',
    demo: true,
    ...n,
  };
  s.notifications.unshift(row);
  note(s, row.id, 'Notification created', row.title, '', 'Draft');
  return row;
}

/**
 * Creates the examples with the same functions that the commands use, so every count, status and
 * history agrees. Only the clock is moved back. All text is fictional.
 */
export function seedNotifications() {
  readShipping();
  const s = storedNotifications();
  s.templates = templates.map(
    ([key, name, tcat, event, category, purpose, channels, subject, title, body], i) => ({
      id: 'TPL-' + (100 + i),
      key,
      name,
      description: name + ' message for ' + event.toLowerCase() + '.',
      templateCategory: tcat,
      category,
      purpose,
      channels,
      language: 'English',
      event,
      subject,
      title,
      body,
      html: html(title, body),
      version: i % 4 === 0 ? 2 : 1,
      versions: [
        ...(i % 4 === 0
          ? [
              {
                version: 2,
                at: stamp,
                by,
                note: 'Clearer wording',
                subject,
                title,
                body,
                html: html(title, body),
              },
            ]
          : []),
        {
          version: 1,
          at: stamp,
          by,
          note: 'First version',
          subject,
          title,
          body: body.replace('Thank you for shopping on {{platformName}}.', ''),
          html: html(title, body),
        },
      ],
      status: i === 27 ? 'Inactive' : 'Active',
      createdBy: by,
      createdAt: stamp,
      updatedAt: stamp,
    }),
  ) satisfies NotificationTemplate[];
  s.segments = segDefs.map(([name, description, recipientType, type, conditions], i) => ({
    id: 'SEG-' + (100 + i),
    name,
    description,
    recipientType,
    type,
    conditions,
    staticIds:
      type === 'Static'
        ? [...people('Customer')]
            .filter((c) => c.attrs.status === 'Active')
            .slice(0, 6)
            .map((c) => c.id)
        : [],
    status: 'Active',
    createdAt: stamp,
    updatedAt: stamp,
    createdBy: by,
  })) satisfies AudienceSegment[];
  const segmentId = (name: string) => s.segments.find((g) => g.name === name)?.id ?? '';
  s.rules = rules.map(
    (
      [
        name,
        key,
        description,
        resolution,
        recipientType,
        channelList,
        priority,
        delay,
        cooldown,
        conditions,
      ],
      i,
    ) => {
      const t = s.templates.find((x) => x.key === key)!;
      return {
        id: 'RUL-' + (100 + i),
        name,
        description,
        event: t.event as EventType,
        conditions,
        recipientType,
        resolution,
        segmentId: '',
        templateId: t.id,
        channels: channelList.filter((c) => t.channels.includes(c)),
        priority,
        delayMinutes: delay,
        cooldownMinutes: cooldown,
        dedupe: cooldown ? 'Rule and recipient within cooldown' : 'Event and rule',
        status: i === 6 || i === 17 || i === 24 ? 'Disabled' : i === 12 ? 'Archived' : 'Active',
        lastTriggeredAt: '',
        createdAt: stamp,
        updatedAt: stamp,
        createdBy: by,
      } satisfies AutomatedNotificationRule;
    },
  );
  // A promotional rule that goes to a segment.
  const promo = s.templates.find((t) => t.key === 'promo.coupon')!;
  s.rules.push({
    id: 'RUL-' + (100 + s.rules.length),
    name: 'Announce new coupons to opted-in customers',
    description: 'Promotional. It respects every opt-out.',
    event: 'Coupon activated',
    conditions: [],
    recipientType: 'Customer',
    resolution: 'Audience segment',
    segmentId: segmentId('Marketing opted in'),
    templateId: promo.id,
    channels: ['In-App', 'Email', 'Push'],
    priority: 'Low',
    delayMinutes: 0,
    cooldownMinutes: 0,
    dedupe: 'Event and rule',
    status: 'Active',
    lastTriggeredAt: '',
    createdAt: stamp,
    updatedAt: stamp,
    createdBy: by,
  });
  s.sequence = Math.max(s.sequence, 1000);

  // Preferences that people changed before the messages. All others use the defaults.
  const prefs: PreferenceSet[] = [];
  const admin = preferenceOf(s, { id: currentAdmin, type: 'Admin' });
  prefs.push({ ...admin, promotional: false, quietFrom: '23:00', quietTo: '06:30' });
  for (const c of [...people('Customer')].slice(0, 6)) {
    const p = preferenceOf(s, c);
    prefs.push({ ...p, promotional: false, channels: { ...p.channels, SMS: false } });
  }
  s.preferences = prefs;
  // Announcements
  const types = [
    'General announcement',
    'Maintenance announcement',
    'Policy update',
    'Platform feature update',
    'Promotional announcement',
    'Security alert',
    'Urgent announcement',
  ] as const;
  const audienceNames = [
    'All users',
    'Customers',
    'Sellers',
    'Delivery agents',
    'Admin users',
    'Audience segment',
  ] as const;
  const statuses = [
    'Published',
    'Published',
    'Scheduled',
    'Draft',
    'Expired',
    'Archived',
    'Published',
    'Draft',
    'Scheduled',
    'Expired',
    'Published',
    'Draft',
    'Published',
    'Archived',
    'Scheduled',
  ] as const;
  s.announcements = statuses.map((status, i) => {
    const startOffset = status === 'Scheduled' ? 2 + i : status === 'Expired' ? -20 - i : -2 - i;
    const startAt = new Date(Date.parse(now()) + startOffset * 86_400_000).toISOString();
    const endAt = new Date(
      Date.parse(startAt) + (status === 'Expired' ? 5 : 14) * 86_400_000,
    ).toISOString();
    return {
      id: 'ANN-' + (100 + i),
      title: [
        'Holiday shipping schedule',
        'Maintenance window on Sunday',
        'Updated seller commission policy',
        'New returns dashboard',
        'Winter collection offers',
        'Review your account security',
        'Payment gateway issue being fixed',
        'New category: Smart Home',
        'Quarterly seller meetup',
        'Changes to refund timelines',
        'Tips for better product photos',
        'Delivery partner update',
        'Seller verification reminder',
        'Old holiday notice',
        'New year offers',
      ][i],
      description: 'Demonstration announcement ' + (i + 1) + '.',
      content:
        'This is a fictional announcement for the demonstration. It shows how an announcement looks to its audience.',
      type: types[i % types.length],
      priority: (['Normal', 'High', 'Normal', 'Low', 'Normal', 'High', 'Urgent'] as const)[i % 7],
      audience: audienceNames[i % audienceNames.length],
      segmentId:
        audienceNames[i % audienceNames.length] === 'Audience segment'
          ? segmentId('Active customers')
          : '',
      location: (
        ['Dashboard banner', 'Notification center', 'Login page notice', 'Header strip'] as const
      )[i % 4],
      startAt,
      endAt,
      dismissible: i % 3 !== 0,
      pinned: i % 5 === 0,
      acknowledgement: i % 4 === 0,
      status:
        status === 'Published' ||
        status === 'Scheduled' ||
        status === 'Draft' ||
        status === 'Expired' ||
        status === 'Archived'
          ? status
          : 'Draft',
      ctaLabel: i % 2 ? 'Read more' : '',
      ctaUrl: i % 2 ? '/admin/notifications/announcements' : '',
      createdBy: by,
      createdAt: startAt,
      updatedAt: startAt,
      acknowledgedBy: i % 4 === 0 && status === 'Published' ? [currentAdmin] : [],
    } satisfies Announcement;
  });

  // Manual notifications. The first ones are dispatched, with their dates spread over about six weeks.
  const aud = audiences(s);
  const plan = Array.from({ length: 100 }, (_, i) => i);
  for (const i of plan) {
    const [title, category, purpose, channelList, subject, message] = library[i % library.length];
    const audience = aud[(i * 5 + (i % 3)) % aud.length];
    const age = 44 - Math.floor(i / 2.4);
    daysAgo(Math.max(0.2, age), () => {
      const n = newNotification(s, {
        title:
          title + (i >= library.length ? ' · round ' + (Math.floor(i / library.length) + 1) : ''),
        category,
        purpose,
        priority: (['Normal', 'High', 'Low', 'Normal', 'Urgent'] as const)[i % 5],
        audience,
        channels: channelList.slice(0, 1 + (i % channelList.length)),
        content: {
          ...emptyContent,
          subject,
          title: subject,
          message,
          html: '<p>' + message + '</p>',
          ctaLabel: i % 3 ? 'Open' : '',
          ctaUrl: i % 3 ? '/admin/dashboard' : '',
        },
        tags: ['demo', purpose.toLowerCase()],
      });
      if (i >= 76 && i < 84) return; // Drafts
      if (i >= 84 && i < 90) {
        // Cancelled: scheduled, then cancelled.
        n.schedule = makeSchedule({
          at: new Date(Date.parse(now()) + 5 * 86_400_000).toISOString(),
          zone: 'Asia/Kolkata',
          recurrence: 'Once',
          until: '',
        });
        move(s, n, 'Scheduled', 'Scheduled for ' + n.schedule.at);
        move(s, n, 'Cancelled', 'Plans changed');
        return;
      }
      try {
        dispatchNow(s, n, { limit: 4 });
        if (i >= 90) move(s, n, 'Archived', 'Archived after review');
      } catch (e) {
        note(s, n.id, 'Dispatch refused', e instanceof Error ? e.message : '');
      }
    });
  }
  // Retries on older failures. Some fail again, which the attempt history keeps.
  daysAgo(1, () => {
    for (const d of s.deliveries.filter((x) => retryable(s, x)).slice(0, 14)) retryDelivery(s, d);
  });
  for (const n of s.notifications)
    if (
      n.snapshot &&
      n.status !== 'Archived' &&
      n.status !== 'Cancelled' &&
      n.status !== 'Draft' &&
      n.status !== 'Scheduled'
    ) {
      const ds = s.deliveries.filter((d) => d.notificationId === n.id);
      const failed = ds.filter((d) => d.status === 'Failed').length;
      const ok = ds.filter((d) => d.status === 'Delivered').length;
      const next = failed === 0 ? 'Completed' : ok > 0 ? 'Partially Failed' : 'Failed';
      if (
        n.status !== next &&
        (n.status === 'Completed' || n.status === 'Partially Failed' || n.status === 'Failed')
      )
        n.status = next;
    }

  // Automated notifications from the real recent events.
  // The latest few events of each kind, so that every active rule meets at least one real event.
  const recentEvents = allEvents(s).filter(
    (e) => Date.parse(e.at) > Date.parse(now()) - 40 * 86_400_000,
  );
  const events = [...new Set(recentEvents.map((e) => e.type))]
    .flatMap((t) => recentEvents.filter((e) => e.type === t).slice(-5))
    .sort((a, b) => a.at.localeCompare(b.at));
  const active = s.rules.filter((r) => r.status === 'Active');
  for (const e of events)
    for (const rule of active.filter((r) => r.event === e.type)) {
      const days = Math.max(0.05, (Date.parse(now()) - Date.parse(e.at)) / 86_400_000);
      daysAgo(days, () => {
        const x = applyRule(s, rule, e, true, 4);
        if (x.reason !== 'The conditions did not match.') s.executions.push(x);
      });
    }
  // A few tested runs and one repeated event, so the histories show every result.
  for (const r of s.rules.filter((x) => x.status === 'Active').slice(0, 3)) testRule(s, r.id);
  const again = s.executions.find((x) => x.result === 'Dispatched');
  if (again) {
    const rule = s.rules.find((r) => r.id === again.ruleId);
    const e = events.find((q) => q.id === again.eventId);
    if (rule && e) s.executions.push(applyRule(s, rule, e, false));
  }

  // Scheduled notifications: future, repeating and a few that are already due.
  const kinds: [number, 'Once' | 'Daily' | 'Weekly' | 'Monthly', boolean][] = [
    ...Array.from({ length: 14 }, (_, i) => [1 + i, 'Once', false] as [number, 'Once', boolean]),
    [1, 'Daily', false],
    [2, 'Weekly', true],
    [3, 'Monthly', false],
    [-0.02, 'Once', false],
    [-0.1, 'Once', false],
    [-1, 'Once', false],
  ];
  kinds.forEach(([days, recurrence, paused], i) => {
    const [title, category, purpose, channelList, subject, message] =
      library[(i * 3 + 1) % library.length];
    const audience = aud[(i + 2) % aud.length];
    const n = newNotification(s, {
      title: 'Scheduled · ' + title,
      category,
      purpose,
      audience,
      channels: channelList.slice(0, 2),
      content: {
        ...emptyContent,
        subject,
        title: subject,
        message,
        html: '<p>' + message + '</p>',
      },
      priority: 'Normal',
    });
    n.schedule = makeSchedule(
      {
        at: new Date(Date.parse(now()) + days * 86_400_000).toISOString(),
        zone: i % 5 === 0 ? 'UTC' : 'Asia/Kolkata',
        recurrence,
        until:
          recurrence === 'Once' ? '' : new Date(Date.parse(now()) + 60 * 86_400_000).toISOString(),
      },
      true,
    );
    n.schedule.paused = paused;
    move(s, n, 'Scheduled', 'Scheduled for ' + n.schedule.at);
  });
  void runKey;

  // Rules look only at events that happen from now on.
  s.eventCursor = now();
  saveNotifications(s);
}
