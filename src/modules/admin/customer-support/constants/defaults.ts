import type { SupportSettings } from '../types';

const category = (
  name: string,
  queue: SupportSettings['categories'][number]['queue'],
  teamId: string,
  subcategories: string,
) => ({ name, queue, teamId, subcategories: subcategories.split('|'), active: true });

export const defaultSettings: SupportSettings = {
  supportEmail: 'support@example.test',
  teams: [
    { id: 'team-front', name: 'Front Line' },
    { id: 'team-orders', name: 'Orders & Delivery' },
    { id: 'team-payments', name: 'Payments & Refunds' },
    { id: 'team-sellers', name: 'Seller Support' },
    { id: 'team-trust', name: 'Trust & Escalations' },
  ],
  categories: [
    category(
      'Customer Complaint',
      'complaint',
      'team-front',
      'Product quality|Incorrect product|Missing items|Damaged products|Late delivery|Payment problems|Refund delays|Seller misconduct|Poor customer service|Account-related issues',
    ),
    category(
      'Seller Dispute',
      'dispute',
      'team-sellers',
      'Customer versus seller|Seller versus platform|Product-related dispute|Refund responsibility|Commission dispute|Settlement complaint|Order fulfilment dispute|Policy violation complaint',
    ),
    category(
      'Order Issue',
      'order',
      'team-orders',
      'Cancellation request|Delayed order|Incorrect order status|Missing products|Partial delivery|Failed delivery|Lost shipment|Incorrect delivery confirmation|Delivery agent complaint',
    ),
    category(
      'Payment Issue',
      'payment',
      'team-payments',
      'Failed payment|Pending payment|Duplicate charge|Incorrect amount|Reconciliation issue|Deducted but order not confirmed|Cash on Delivery complaint|Payment refund delay',
    ),
    category(
      'Return & Refund',
      'refund',
      'team-payments',
      'Return pickup delay|Rejected return dispute|Refund delay|Partial refund complaint|Incorrect refund amount|Missing refund|Damaged replacement',
    ),
    category(
      'Account & Registration',
      'general',
      'team-front',
      'Login|Profile update|Verification',
    ),
    category('General Enquiry', 'general', 'team-front', 'Question|Feedback|Other'),
  ],
  defaultPriority: 'Medium',
  ticketPrefix: 'TKT',
  ticketDigits: 6,
  dayStart: '09:00',
  dayEnd: '18:00',
  workingDays: [1, 2, 3, 4, 5, 6],
  autoAssign: true,
  escalationDueHours: 24,
  autoCloseDays: 7,
  requireAssigneeToResolve: true,
  allowReopen: true,
  reopenDays: 30,
  maxAttachments: 5,
  maxAttachmentMb: 2,
  allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'],
  satisfactionEnabled: true,
  satisfactionPrompt: 'How satisfied are you with the support you received?',
};
