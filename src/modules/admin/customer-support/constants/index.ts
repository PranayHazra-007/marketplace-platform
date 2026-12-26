export const root = '/admin/customer-support/';
export const statuses = [
  'Open',
  'Assigned',
  'In Progress',
  'Awaiting Customer Response',
  'Awaiting Seller Response',
  'Resolved',
  'Closed',
  'Reopened',
  'Cancelled',
] as const;
export const priorities = ['Low', 'Medium', 'High', 'Urgent', 'Critical'] as const;
export const requesterTypes = ['Customer', 'Seller', 'Delivery Agent'] as const;
export const queues = ['general', 'complaint', 'dispute', 'order', 'payment', 'refund'] as const;
export const availabilities = ['Available', 'Busy', 'Away', 'Offline'] as const;
export const slaStates = [
  'Within SLA',
  'Approaching Deadline',
  'Breached',
  'Paused',
  'Completed',
] as const;
export const escalationLevels = [
  'Level 1: Support Agent',
  'Level 2: Senior Support Agent',
  'Level 3: Support Manager',
  'Level 4: Super Admin',
] as const;
export const escalationStatuses = [
  'Active',
  'Acknowledged',
  'Resolved',
  'Cancelled',
  'Superseded',
] as const;
export const articleCategories = [
  'General FAQs',
  'Account and Registration',
  'Orders',
  'Payments',
  'Shipping and Delivery',
  'Returns and Refunds',
  'Seller Support',
  'Marketplace Policies',
] as const;
export const articleStatuses = ['Draft', 'Published', 'Archived'] as const;
export const placeholders = ['customerName', 'ticketId', 'orderId', 'agentName'] as const;
export const attachmentTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
] as const;
export const reportNames = [
  'Ticket volume',
  'Ticket resolution',
  'First response time',
  'Resolution time',
  'SLA compliance',
  'Agent performance',
  'Escalations',
  'Complaint categories',
  'Customer satisfaction',
  'Seller disputes',
] as const;

type Status = (typeof statuses)[number];
export const transitions: Record<Status, readonly Status[]> = {
  Open: ['Assigned', 'In Progress', 'Cancelled'],
  Assigned: [
    'Open',
    'In Progress',
    'Awaiting Customer Response',
    'Awaiting Seller Response',
    'Resolved',
    'Cancelled',
  ],
  'In Progress': [
    'Awaiting Customer Response',
    'Awaiting Seller Response',
    'Resolved',
    'Cancelled',
  ],
  'Awaiting Customer Response': ['In Progress', 'Resolved', 'Cancelled'],
  'Awaiting Seller Response': ['In Progress', 'Resolved', 'Cancelled'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: [
    'Assigned',
    'In Progress',
    'Awaiting Customer Response',
    'Awaiting Seller Response',
    'Resolved',
    'Cancelled',
  ],
  Cancelled: [],
};
/** Statuses in which no more agent work is expected. */
export const doneStatuses: readonly Status[] = ['Resolved', 'Closed', 'Cancelled'];
