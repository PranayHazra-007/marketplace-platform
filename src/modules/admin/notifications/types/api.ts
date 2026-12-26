import type { Filters, Result } from '../../customers/shared/contracts';
import type {
  Announcement,
  AudienceSegment,
  AutomatedNotificationRule,
  DomainEvent,
  Notification,
  NotificationActivity,
  NotificationDelivery,
  NotificationSettings,
  NotificationTemplate,
  RuleExecution,
} from './index';
import type { NotificationChannel } from './index';
import type { VariableDef } from '../constants';

export type { Filters, Result };
export type Metrics = {
  total: number;
  delivered: number;
  failed: number;
  skipped: number;
  queued: number;
  sent: number;
  attempts: number;
  successRate: number | null;
  failureRate: number | null;
  openRate: number | null;
  readRate: number | null;
  clickRate: number | null;
  avgSeconds: number | null;
};
export type Abilities = Record<
  | 'edit'
  | 'send'
  | 'schedule'
  | 'reschedule'
  | 'cancel'
  | 'retry'
  | 'archive'
  | 'delete'
  | 'duplicate'
  | 'pause',
  boolean
>;
export type NotificationDetail = {
  notification: Notification;
  can: Abilities;
  metrics: Metrics & {
    eligible: number;
    recipients: number;
    opened: number;
    clicked: number;
    read: number;
  };
  byChannel: {
    channel: string;
    delivered: number;
    failed: number;
    skipped: number;
    opened: number | null;
    clicked: number | null;
  }[];
  recipients: { id: string; type: string; name: string }[];
  deliveries: NotificationDelivery[];
  activity: NotificationActivity[];
  template: { id: string; name: string; version: number; current: number } | null;
  rule: { id: string; name: string } | null;
  settings: NotificationSettings;
};
export type DeliveryDetail = {
  delivery: NotificationDelivery;
  retryable: boolean;
  notification: { id: string; title: string; status: string; purpose: string } | null;
  maxRetries: number;
};
export type TemplateDetail = {
  template: NotificationTemplate;
  usedBy: { id: string; name: string; status: string }[];
  sent: { id: string; title: string; version: number; status: string }[];
  activity: NotificationActivity[];
  variables: VariableDef[];
};
export type RuleDetail = {
  rule: AutomatedNotificationRule;
  template: { id: string; name: string; status: string; version: number } | null;
  segment: string;
  executions: RuleExecution[];
  notifications: { id: string; title: string; status: string }[];
  activity: NotificationActivity[];
  variables: string[];
};
export type SegmentDetail = {
  segment: AudienceSegment;
  count: number;
  sample: { id: string; name: string; type: string; email: string }[];
  usedBy: { kind: string; id: string; name: string }[];
  activity: NotificationActivity[];
};
export type AnnouncementDetail = {
  announcement: Announcement;
  notification: Notification | null;
  segment: string;
  activity: NotificationActivity[];
};
export type AudiencePreview = {
  eligible: number;
  processed: number;
  batch: number;
  sample: { id: string; type: string; name: string; email: string }[];
};
export type RuleTest = {
  execution: RuleExecution;
  recipients: { name: string; type: string }[];
  previews: {
    channel: string;
    subject: string;
    title: string;
    message: string;
    missing: string[];
  }[];
  event: DomainEvent;
};
export type Config = {
  settings: NotificationSettings;
  categories: readonly string[];
  zones: readonly string[];
  recipientTypes: readonly string[];
  eventTypes: readonly string[];
  eventVariables: Record<string, string[]>;
  variables: VariableDef[];
  templates: {
    id: string;
    name: string;
    key: string;
    event: string;
    channels: NotificationChannel[];
    status: string;
    category: string;
    purpose: string;
    subject: string;
    title: string;
    body: string;
    html: string;
    version: number;
  }[];
  segments: { id: string; name: string; recipientType: string; type: string; status: string }[];
  rules: { id: string; name: string }[];
};
export type RecipientHit = { id: string; type: string; name: string; hint: string };
