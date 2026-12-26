import { apiRequest } from '@/services/api/client';
import { editPath, lists, type Command, type Section } from '../schemas';
import type {
  AnnouncementDetail,
  AudiencePreview,
  Config,
  DeliveryDetail,
  Filters,
  NotificationDetail,
  RecipientHit,
  Result,
  RuleDetail,
  RuleTest,
  SegmentDetail,
  TemplateDetail,
} from '../types/api';
import type { AudienceSpec, RecipientType } from '../types';

const base = '/admin/';
const e = encodeURIComponent;
const get = <T>(path: string) => apiRequest<T>(base + path);
const post = <T>(path: string, body: unknown) =>
  apiRequest<T>(base + path, { method: 'POST', body: JSON.stringify(body) });

export const loadList = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const listSource = (section: Section, placeholder: string) => ({
  scope: 'notifications',
  key: section,
  placeholder,
  load: (f: Filters) => loadList(section, f),
});
export const loadConfig = () => get<Config>('notifications/config');
export const loadDetail = {
  notification: (id: string) => get<NotificationDetail>('notifications/' + e(id)),
  delivery: (id: string) => get<DeliveryDetail>('notifications/deliveries/' + e(id)),
  template: (id: string) => get<TemplateDetail>('notifications/templates/' + e(id)),
  rule: (id: string) => get<RuleDetail>('notifications/rules/' + e(id)),
  segment: (id: string) => get<SegmentDetail>('notifications/segments/' + e(id)),
  announcement: (id: string) => get<AnnouncementDetail>('notifications/announcements/' + e(id)),
};
export const searchRecipients = (type: RecipientType, search: string) =>
  get<RecipientHit[]>('notifications/recipients?' + new URLSearchParams({ type, search }));
export const previewAudience = (spec: AudienceSpec) =>
  post<AudiencePreview>('notifications/audience/preview', spec);
export const previewSegment = (segment: unknown) =>
  post<{ count: number; sample: AudiencePreview['sample'] }>(
    'notifications/segments/preview',
    segment,
  );
export const testRule = (id: string, event?: unknown) =>
  post<RuleTest>('notifications/rules/' + e(id) + '/test', { event });

export function send(c: Command) {
  const id = String(('id' in c && c.id) || '');
  const [method, path] = editPath(c.action, id);
  const url = path
    .replace(':id', e(id))
    .replace(':userId', 'userId' in c ? e(String(c.userId)) : '');
  return apiRequest<{ id: string }>(base + url, { method, body: JSON.stringify(c) });
}
