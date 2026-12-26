export const root = '/admin/notifications/';

export const channels = ['In-App', 'Email', 'SMS', 'Push', 'WhatsApp'] as const;
export const categories = [
  'Order Updates',
  'Payment Updates',
  'Shipping Updates',
  'Return and Refund Updates',
  'Account and Security',
  'Seller Management',
  'Product Approval',
  'Inventory Alerts',
  'Warehouse Alerts',
  'Delivery Assignment',
  'Promotions and Offers',
  'Customer Support',
  'Reviews and Ratings',
  'Platform Announcements',
  'System Alerts',
] as const;
export const purposes = [
  'Transactional',
  'Operational',
  'Promotional',
  'Security',
  'System',
] as const;
/** The default purpose of each category. A notification can still choose another one. */
export const categoryPurpose: Record<(typeof categories)[number], (typeof purposes)[number]> = {
  'Order Updates': 'Transactional',
  'Payment Updates': 'Transactional',
  'Shipping Updates': 'Transactional',
  'Return and Refund Updates': 'Transactional',
  'Account and Security': 'Security',
  'Seller Management': 'Operational',
  'Product Approval': 'Operational',
  'Inventory Alerts': 'Operational',
  'Warehouse Alerts': 'Operational',
  'Delivery Assignment': 'Operational',
  'Promotions and Offers': 'Promotional',
  'Customer Support': 'Transactional',
  'Reviews and Ratings': 'Operational',
  'Platform Announcements': 'Operational',
  'System Alerts': 'System',
};
export const priorities = ['Low', 'Normal', 'High', 'Urgent'] as const;
export const notificationStatuses = [
  'Draft',
  'Scheduled',
  'Queued',
  'Processing',
  'Completed',
  'Partially Failed',
  'Failed',
  'Cancelled',
  'Archived',
] as const;
export const deliveryStatuses = [
  'Pending',
  'Queued',
  'Sent',
  'Delivered',
  'Failed',
  'Skipped',
  'Cancelled',
] as const;
export const engagementEvents = ['Read', 'Opened', 'Clicked', 'Dismissed'] as const;
export const recipientTypes = ['Customer', 'Seller', 'Delivery Agent', 'Admin'] as const;
export const audienceModes = [
  'All eligible users',
  'All customers',
  'All sellers',
  'All delivery agents',
  'All admin users',
  'Specific customers',
  'Specific sellers',
  'Specific delivery agents',
  'Specific admin users',
  'Audience segment',
  'Custom filters',
] as const;
export const sources = ['Manual', 'Automated', 'Announcement'] as const;
export const zones = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
] as const;
export const languages = ['English', 'Hindi', 'Bengali'] as const;
export const recurrences = ['Once', 'Daily', 'Weekly', 'Monthly'] as const;

/** Notification level. Delivery and engagement have their own fields. */
export const notificationFlow: Record<
  (typeof notificationStatuses)[number],
  readonly (typeof notificationStatuses)[number][]
> = {
  Draft: ['Scheduled', 'Queued', 'Archived'],
  Scheduled: ['Scheduled', 'Queued', 'Cancelled', 'Draft'],
  Queued: ['Processing', 'Cancelled'],
  Processing: ['Completed', 'Partially Failed', 'Failed'],
  Completed: ['Archived'],
  'Partially Failed': ['Completed', 'Partially Failed', 'Archived'],
  Failed: ['Completed', 'Partially Failed', 'Failed', 'Archived'],
  Cancelled: ['Archived', 'Draft'],
  Archived: [],
};
export const deliveryFlow: Record<
  (typeof deliveryStatuses)[number],
  readonly (typeof deliveryStatuses)[number][]
> = {
  Pending: ['Queued', 'Skipped', 'Cancelled'],
  Queued: ['Sent', 'Failed', 'Skipped', 'Cancelled'],
  Sent: ['Delivered', 'Failed'],
  Delivered: [],
  Failed: ['Queued'],
  Skipped: [],
  Cancelled: [],
};
export const failureReasons = {
  invalid: 'Invalid recipient address',
  phone: 'Missing phone number',
  disabled: 'Channel disabled',
  preference: 'Recipient preference restriction',
  timeout: 'Simulated provider timeout',
  rate: 'Simulated rate limit',
  variables: 'Missing template variables',
  quiet: 'Quiet hours',
  noDevice: 'No registered device',
} as const;
export type FailureReason = (typeof failureReasons)[keyof typeof failureReasons];
/** Failures that a later attempt can fix. The others need a change in the data first. */
export const retriable: readonly string[] = [failureReasons.timeout, failureReasons.rate];
/** Engagement can be measured only on channels that report it. */
export const engagementChannels: Record<string, readonly string[]> = {
  Read: ['In-App'],
  Opened: ['Email', 'Push'],
  Clicked: ['In-App', 'Email', 'Push'],
  Dismissed: ['In-App', 'Push'],
};

// Events and variables

export const eventGroups = {
  'Authentication and Users': [
    'Customer registered',
    'Seller registered',
    'Seller approved',
    'Seller rejected',
    'Account suspended',
    'Account restored',
  ],
  'Catalog and Inventory': [
    'Product submitted for approval',
    'Product approved',
    'Product rejected',
    'Product stock below threshold',
    'Product out of stock',
  ],
  'Orders and Payments': [
    'Order created',
    'Order confirmed',
    'Order cancelled',
    'Payment successful',
    'Payment failed',
    'Payment pending',
  ],
  Shipping: [
    'Shipment created',
    'Delivery agent assigned',
    'Order shipped',
    'Order out for delivery',
    'Order delivered',
    'Delivery failed',
  ],
  'Returns and Refunds': [
    'Return requested',
    'Return approved',
    'Return rejected',
    'Refund processed',
  ],
  'Customer Support': [
    'Support ticket created',
    'Support ticket assigned',
    'New ticket reply',
    'Ticket escalated',
    'Ticket resolved',
    'SLA breached',
  ],
  Marketing: ['Coupon activated', 'Campaign started', 'Campaign ending soon'],
} as const;
export type EventType = (typeof eventGroups)[keyof typeof eventGroups][number];
export const eventTypes = Object.values(eventGroups).flat() as EventType[];
export const eventGroupOf = (type: string) =>
  Object.entries(eventGroups).find(([, list]) => (list as readonly string[]).includes(type))?.[0] ??
  'Other';

export type VariableDef = { key: string; label: string; group: string; sample: string };
export const variableDefs: VariableDef[] = [
  { key: 'customerName', label: 'Customer name', group: 'People', sample: 'Aarav Sharma' },
  { key: 'sellerName', label: 'Seller name', group: 'People', sample: 'Urban Thread' },
  {
    key: 'deliveryAgentName',
    label: 'Delivery agent name',
    group: 'People',
    sample: 'Demo Agent Rohan',
  },
  { key: 'orderId', label: 'Order number', group: 'Order', sample: 'ORD-ADMIN-1042' },
  { key: 'orderTotal', label: 'Order total', group: 'Order', sample: '₹2,499.00' },
  { key: 'paymentId', label: 'Payment reference', group: 'Payment', sample: 'PAY-ORD-ADMIN-1042' },
  { key: 'paymentAmount', label: 'Payment amount', group: 'Payment', sample: '₹2,499.00' },
  { key: 'shipmentId', label: 'Shipment number', group: 'Shipping', sample: 'SHP-1021' },
  { key: 'trackingNumber', label: 'Tracking number', group: 'Shipping', sample: 'MKT0000123456' },
  {
    key: 'estimatedDeliveryDate',
    label: 'Estimated delivery date',
    group: 'Shipping',
    sample: '30 Dec 2026',
  },
  {
    key: 'productName',
    label: 'Product name',
    group: 'Product',
    sample: 'Studio Wireless Headphones',
  },
  { key: 'stockQuantity', label: 'Stock quantity', group: 'Product', sample: '4' },
  { key: 'refundAmount', label: 'Refund amount', group: 'Refund', sample: '₹1,499.00' },
  { key: 'ticketId', label: 'Support ticket', group: 'Support', sample: 'TKT-1012' },
  { key: 'couponCode', label: 'Coupon code', group: 'Marketing', sample: 'WELCOME10' },
  { key: 'platformName', label: 'Platform name', group: 'Platform', sample: 'Commerce Admin' },
  {
    key: 'supportEmail',
    label: 'Support email',
    group: 'Platform',
    sample: 'support@example.test',
  },
];
const common = ['platformName', 'supportEmail'];
/** Variables that make sense for each event. Platform values are always available. */
export const eventVariables: Record<EventType, string[]> = {
  'Customer registered': ['customerName'],
  'Seller registered': ['sellerName'],
  'Seller approved': ['sellerName'],
  'Seller rejected': ['sellerName'],
  'Account suspended': ['customerName', 'sellerName'],
  'Account restored': ['customerName', 'sellerName'],
  'Product submitted for approval': ['sellerName', 'productName'],
  'Product approved': ['sellerName', 'productName'],
  'Product rejected': ['sellerName', 'productName'],
  'Product stock below threshold': ['sellerName', 'productName', 'stockQuantity'],
  'Product out of stock': ['sellerName', 'productName', 'stockQuantity'],
  'Order created': ['customerName', 'orderId', 'orderTotal', 'sellerName'],
  'Order confirmed': ['customerName', 'orderId', 'orderTotal'],
  'Order cancelled': ['customerName', 'orderId', 'orderTotal', 'refundAmount'],
  'Payment successful': ['customerName', 'orderId', 'paymentId', 'paymentAmount'],
  'Payment failed': ['customerName', 'orderId', 'paymentId', 'paymentAmount'],
  'Payment pending': ['customerName', 'orderId', 'paymentId', 'paymentAmount'],
  'Shipment created': ['customerName', 'orderId', 'shipmentId'],
  'Delivery agent assigned': [
    'customerName',
    'deliveryAgentName',
    'orderId',
    'shipmentId',
    'trackingNumber',
    'estimatedDeliveryDate',
  ],
  'Order shipped': [
    'customerName',
    'orderId',
    'shipmentId',
    'trackingNumber',
    'estimatedDeliveryDate',
  ],
  'Order out for delivery': [
    'customerName',
    'orderId',
    'shipmentId',
    'trackingNumber',
    'deliveryAgentName',
  ],
  'Order delivered': ['customerName', 'orderId', 'shipmentId'],
  'Delivery failed': ['customerName', 'orderId', 'shipmentId', 'trackingNumber'],
  'Return requested': ['customerName', 'orderId', 'productName'],
  'Return approved': ['customerName', 'orderId', 'productName'],
  'Return rejected': ['customerName', 'orderId', 'productName'],
  'Refund processed': ['customerName', 'orderId', 'refundAmount'],
  'Support ticket created': ['customerName', 'ticketId'],
  'Support ticket assigned': ['customerName', 'ticketId'],
  'New ticket reply': ['customerName', 'ticketId'],
  'Ticket escalated': ['customerName', 'ticketId'],
  'Ticket resolved': ['customerName', 'ticketId'],
  'SLA breached': ['ticketId'],
  'Coupon activated': ['couponCode'],
  'Campaign started': ['couponCode'],
  'Campaign ending soon': ['couponCode'],
};
/** The set of placeholders that one event can fill. */
export const variablesFor = (event: string): string[] => [
  ...(eventVariables[event as EventType] ?? []),
  ...common,
];
/** The most general set, for a template that is not tied to one event. */
export const allVariableKeys = variableDefs.map((v) => v.key);
/** Names that must never appear in a template. */
export const forbiddenWords =
  /\{\{\s*(password|token|secret|otp|apikey|api_key|accessToken|cvv|cardNumber)\s*\}\}/i;

export const templateCategories = [
  'Order confirmation',
  'Order cancellation',
  'Payment success',
  'Payment failure',
  'Shipping confirmation',
  'Delivery confirmation',
  'Refund processed',
  'Seller registration',
  'Seller approval',
  'Product approval',
  'Low stock warning',
  'Support ticket created',
  'Support ticket reply',
  'Promotional offers',
  'System alerts',
] as const;
export const announcementTypes = [
  'General announcement',
  'Maintenance announcement',
  'Policy update',
  'Platform feature update',
  'Promotional announcement',
  'Security alert',
  'Urgent announcement',
] as const;
export const announcementStatuses = [
  'Draft',
  'Scheduled',
  'Published',
  'Expired',
  'Archived',
] as const;
export const announcementAudiences = [
  'All users',
  'Customers',
  'Sellers',
  'Delivery agents',
  'Admin users',
  'Audience segment',
] as const;
export const displayLocations = [
  'Dashboard banner',
  'Notification center',
  'Login page notice',
  'Header strip',
] as const;
export const templateStatuses = ['Active', 'Inactive', 'Archived'] as const;
export const ruleStatuses = ['Active', 'Disabled', 'Archived'] as const;
export const segmentStatuses = ['Active', 'Inactive', 'Archived'] as const;
export const resolutions = [
  'Customer of the event',
  'Seller of the event',
  'Delivery agent of the event',
  'All admin users',
  'Audience segment',
] as const;
export const operators = ['=', '!=', '>', '>=', '<', '<=', 'contains'] as const;
export const dedupeModes = [
  'Event and rule',
  'Event, rule and recipient',
  'Rule and recipient within cooldown',
] as const;
export const reportNames = [
  'Notification volume report',
  'Channel performance report',
  'Recipient-type performance report',
  'Delivery success and failure report',
  'Template performance report',
  'Automation performance report',
  'Campaign engagement report',
  'Failure reason breakdown',
  'Scheduling performance report',
  'Audience segment performance report',
] as const;
export const segmentFields: Record<
  (typeof recipientTypes)[number],
  { key: string; label: string; kind: 'text' | 'number' | 'date' | 'choice'; options?: string[] }[]
> = {
  Customer: [
    {
      key: 'status',
      label: 'Account status',
      kind: 'choice',
      options: ['Active', 'Inactive', 'Suspended', 'Closed'],
    },
    { key: 'registered', label: 'Registration date', kind: 'date' },
    { key: 'city', label: 'Location (city)', kind: 'text' },
    { key: 'orders', label: 'Total orders', kind: 'number' },
    { key: 'spending', label: 'Total spending (INR)', kind: 'number' },
    { key: 'lastPurchase', label: 'Last order date', kind: 'date' },
    { key: 'group', label: 'Customer group', kind: 'text' },
    {
      key: 'marketing',
      label: 'Marketing preference',
      kind: 'choice',
      options: ['Opted in', 'Opted out'],
    },
  ],
  Seller: [
    {
      key: 'approval',
      label: 'Approval status',
      kind: 'choice',
      options: ['approved', 'pending', 'rejected'],
    },
    {
      key: 'status',
      label: 'Account status',
      kind: 'choice',
      options: ['active', 'suspended', 'inactive'],
    },
    { key: 'category', label: 'Seller category', kind: 'text' },
    { key: 'registered', label: 'Registration date', kind: 'date' },
    { key: 'products', label: 'Product count', kind: 'number' },
    { key: 'sales', label: 'Sales (INR)', kind: 'number' },
    { key: 'city', label: 'Location (city)', kind: 'text' },
  ],
  'Delivery Agent': [
    { key: 'status', label: 'Account status', kind: 'choice', options: ['Available', 'Off duty'] },
    { key: 'zone', label: 'Assigned region', kind: 'text' },
    { key: 'deliveries', label: 'Completed deliveries', kind: 'number' },
  ],
  Admin: [
    {
      key: 'role',
      label: 'Role',
      kind: 'choice',
      options: ['Super Admin', 'Operations Manager', 'Support Lead', 'Catalog Manager'],
    },
    { key: 'status', label: 'Account status', kind: 'choice', options: ['Active', 'Inactive'] },
    { key: 'team', label: 'Team', kind: 'text' },
  ],
};
/** Fields that a rule condition can test. An event only has the ones that fit it. */
export const conditionFields = [
  'orderTotal',
  'paymentAmount',
  'refundAmount',
  'stockQuantity',
  'city',
  'paymentMethod',
  'priority',
  'category',
  'productName',
] as const;
export const moneyKeys = ['orderTotal', 'paymentAmount', 'refundAmount'];
