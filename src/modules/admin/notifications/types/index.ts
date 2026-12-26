import type {
  announcementAudiences,
  announcementStatuses,
  announcementTypes,
  audienceModes,
  categories,
  channels,
  deliveryStatuses,
  displayLocations,
  engagementEvents,
  EventType,
  languages,
  notificationStatuses,
  priorities,
  purposes,
  recipientTypes,
  recurrences,
  ruleStatuses,
  segmentStatuses,
  sources,
  templateStatuses,
  zones,
} from '../constants';

export type NotificationChannel = (typeof channels)[number];
export type NotificationCategory = (typeof categories)[number];
export type NotificationPurpose = (typeof purposes)[number];
export type NotificationPriority = (typeof priorities)[number];
export type NotificationStatus = (typeof notificationStatuses)[number];
export type DeliveryStatus = (typeof deliveryStatuses)[number];
export type EngagementEvent = (typeof engagementEvents)[number];
export type RecipientType = (typeof recipientTypes)[number];
export type AudienceMode = (typeof audienceModes)[number];
export type NotificationSource = (typeof sources)[number];
export type Language = (typeof languages)[number];
export type Zone = (typeof zones)[number];
export type Recurrence = (typeof recurrences)[number];

export type AudienceCondition = {
  field: string;
  op: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains';
  value: string;
};
export type AudienceSpec = {
  mode: AudienceMode;
  /** Chosen people for the "Specific" modes. */
  ids: string[];
  segmentId: string;
  /** For "Custom filters". */
  recipientType: RecipientType;
  conditions: AudienceCondition[];
};
export type NotificationContent = {
  subject: string;
  title: string;
  message: string;
  /** Rich email body. Always sanitized before it is shown. */
  html: string;
  image: string;
  ctaLabel: string;
  ctaUrl: string;
  deepLink: string;
};
export type Recipient = {
  id: string;
  type: RecipientType;
  name: string;
  email: string;
  phone: string;
  deviceRegistered: boolean;
  /** Extra fields the segment filters use. */
  attrs: Record<string, string | number>;
};
export type RecipientRef = { id: string; type: RecipientType };
export type RecipientSnapshot = {
  /** People who matched when the notification was dispatched. */
  eligible: number;
  /** People that the mock dispatch processed. The mock batch size caps it. */
  processed: number;
  capped: boolean;
  takenAt: string;
  people: RecipientRef[];
};
export type Schedule = {
  at: string;
  zone: Zone;
  recurrence: Recurrence;
  until: string;
  paused: boolean;
  /** One key per run, so a repeated process never sends the same run twice. */
  lastRunKey: string;
  runs: { key: string; at: string; result: string }[];
};
export type NotificationActivity = {
  id: string;
  notificationId: string;
  reference: string;
  type: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  at: string;
};
export type Notification = {
  id: string;
  title: string;
  category: NotificationCategory;
  purpose: NotificationPurpose;
  description: string;
  priority: NotificationPriority;
  tags: string[];
  audience: AudienceSpec;
  channels: NotificationChannel[];
  content: NotificationContent;
  templateId: string;
  /** The template version used at dispatch. Later template edits never change it. */
  templateVersion: number;
  status: NotificationStatus;
  source: NotificationSource;
  ruleId: string;
  eventId: string;
  announcementId: string;
  schedule: Schedule | null;
  snapshot: RecipientSnapshot | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  sentAt: string;
  archivedFrom: NotificationStatus | '';
  /** Marks examples that were created for the demonstration. */
  demo: boolean;
};
export type DeliveryAttempt = {
  n: number;
  at: string;
  result: 'Sent' | 'Delivered' | 'Failed' | 'Skipped';
  reason: string;
};
export type NotificationEngagement = Partial<Record<EngagementEvent, string>>;
export type NotificationDelivery = {
  id: string;
  notificationId: string;
  recipientId: string;
  recipientType: RecipientType;
  recipientName: string;
  /** Contact details are masked. */
  contact: string;
  channel: NotificationChannel;
  status: DeliveryStatus;
  attempts: DeliveryAttempt[];
  queuedAt: string;
  sentAt: string;
  deliveredAt: string;
  failedAt: string;
  failureReason: string;
  engagement: NotificationEngagement;
  /** Text of this recipient's copy, with variables filled in. */
  title: string;
  message: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  /** The run of a repeating schedule. Empty for a single dispatch. */
  run: string;
};
export type TemplateVersion = {
  version: number;
  at: string;
  by: string;
  note: string;
  subject: string;
  title: string;
  body: string;
  html: string;
};
export type NotificationTemplate = {
  id: string;
  key: string;
  name: string;
  description: string;
  templateCategory: string;
  category: NotificationCategory;
  purpose: NotificationPurpose;
  channels: NotificationChannel[];
  language: Language;
  event: EventType | '';
  subject: string;
  title: string;
  body: string;
  html: string;
  version: number;
  versions: TemplateVersion[];
  status: (typeof templateStatuses)[number];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};
export type Announcement = {
  id: string;
  title: string;
  description: string;
  content: string;
  type: (typeof announcementTypes)[number];
  priority: NotificationPriority;
  audience: (typeof announcementAudiences)[number];
  segmentId: string;
  location: (typeof displayLocations)[number];
  startAt: string;
  endAt: string;
  dismissible: boolean;
  pinned: boolean;
  acknowledgement: boolean;
  status: (typeof announcementStatuses)[number];
  ctaLabel: string;
  ctaUrl: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  acknowledgedBy: string[];
};
export type RuleCondition = { field: string; op: AudienceCondition['op']; value: string };
export type AutomatedNotificationRule = {
  id: string;
  name: string;
  description: string;
  event: EventType;
  conditions: RuleCondition[];
  recipientType: RecipientType;
  resolution: (typeof import('../constants').resolutions)[number];
  segmentId: string;
  templateId: string;
  channels: NotificationChannel[];
  priority: NotificationPriority;
  delayMinutes: number;
  cooldownMinutes: number;
  dedupe: (typeof import('../constants').dedupeModes)[number];
  status: (typeof ruleStatuses)[number];
  lastTriggeredAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};
export type DomainEvent = {
  id: string;
  type: EventType;
  at: string;
  module: string;
  entityType: string;
  entityId: string;
  /** Who the event is about. */
  customerId: string;
  sellerId: string;
  agentId: string;
  data: Record<string, string | number>;
  simulated: boolean;
};
export type RuleExecution = {
  id: string;
  ruleId: string;
  eventId: string;
  eventType: string;
  at: string;
  result: 'Dispatched' | 'Scheduled' | 'Skipped' | 'Duplicate' | 'Test' | 'Failed';
  reason: string;
  notificationId: string;
  recipients: number;
  /** One key per event, rule and recipient scope. */
  key: string;
};
export type AudienceSegment = {
  id: string;
  name: string;
  description: string;
  recipientType: RecipientType;
  type: 'Static' | 'Dynamic';
  conditions: AudienceCondition[];
  staticIds: string[];
  status: (typeof segmentStatuses)[number];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};
export type PreferenceSet = {
  userId: string;
  channels: Record<NotificationChannel, boolean>;
  promotional: boolean;
  categories: Partial<Record<NotificationCategory, boolean>>;
  quietFrom: string;
  quietTo: string;
  language: Language;
  zone: Zone;
};
export type NotificationSettings = {
  latency: number;
  platformName: string;
  defaultLanguage: Language;
  defaultZone: Zone;
  defaultPriority: NotificationPriority;
  defaultCategory: NotificationCategory;
  channelEnabled: Record<NotificationChannel, boolean>;
  senderName: string;
  senderEmail: string;
  replyTo: string;
  emailFooter: string;
  supportContact: string;
  maxRetries: number;
  retryDelayMinutes: number;
  batchSize: number;
  rateLimitPerMinute: number;
  duplicatePrevention: boolean;
  retentionDays: number;
  quietFrom: string;
  quietTo: string;
  automationEnabled: boolean;
  defaultRuleDelayMinutes: number;
  duplicateEvents: 'Skip' | 'Allow after cooldown';
  failedExecution: 'Record and continue' | 'Record and stop';
  announcementDays: number;
  announcementPriority: NotificationPriority;
  announcementDismissible: boolean;
};
export type NotificationStore = {
  version: 1;
  seeded: boolean;
  sequence: number;
  revision: number;
  notifications: Notification[];
  deliveries: NotificationDelivery[];
  templates: NotificationTemplate[];
  rules: AutomatedNotificationRule[];
  executions: RuleExecution[];
  segments: AudienceSegment[];
  announcements: Announcement[];
  /** Recipient preferences that were changed. All others come from the defaults. */
  preferences: PreferenceSet[];
  simulatedEvents: DomainEvent[];
  /** Domain events up to this time have been looked at by the rules. */
  eventCursor: string;
  activity: NotificationActivity[];
  settings: NotificationSettings;
};
