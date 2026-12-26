import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { removeProductImage } from '@/modules/admin/products/utils/product-media';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../../customers/shared/contracts';
import {
  lists,
  type Command,
  type Config,
  type Device,
  type EntryDetail,
  type Kind,
  type Section2,
  type Settings,
  type Validation,
} from '../types/domain';
import type { RHomepage, RMenu, RFooter, RBanner } from '../types/storefront';

const base = '/admin/';
const key = ['admin', 'cms'];
const get = <T>(path: string) => apiRequest<T>(base + path);
const post = <T>(path: string, body: unknown) =>
  apiRequest<T>(base + path, { method: 'POST', body: JSON.stringify(body) });
export const apiPaths: Record<Kind, string> = {
  homepage: 'cms/homepage',
  banner: 'cms/banners',
  slider: 'cms/sliders',
  'category-collection': 'cms/category-collections',
  'product-collection': 'cms/product-collections',
  'promo-section': 'cms/promotional-sections',
  menu: 'cms/menus',
  footer: 'cms/footer',
  page: 'cms/pages',
  article: 'cms/articles',
};
export const loadCms = (section: Section2, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const cmsSource = (section: Section2, placeholder: string) => ({
  scope: 'cms',
  key: section,
  placeholder,
  load: (f: Filters) => loadCms(section, f),
});
export const useCmsList = (section: Section2, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadCms(section, filters),
    placeholderData: keepPreviousData,
  });
export const useCmsConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('cms/config') });
export const useEntry = <K extends Kind>(kind: K, id: string) =>
  useQuery({
    queryKey: [...key, 'entry', kind, id],
    queryFn: () =>
      get<EntryDetail<K>>(
        apiPaths[kind] +
          (id && kind !== 'homepage' && kind !== 'footer' ? '/' + encodeURIComponent(id) : ''),
      ),
    enabled: !!id || kind === 'homepage' || kind === 'footer',
    retry: false,
  });
export const useVersion = (entryId: string, number: number | null) =>
  useQuery({
    queryKey: [...key, 'version', entryId, number],
    queryFn: () =>
      get<{
        version: { number: number; notes: string; createdAt: string; publishedAt: string };
        snapshot: unknown;
      }>('cms/versions/' + entryId + '/' + number),
    enabled: !!entryId && number !== null,
  });
export const useMediaDetail = (id: string) =>
  useQuery({
    queryKey: [...key, 'media', id],
    queryFn: () =>
      get<{
        asset: Config['media'][number] & { source: 'Upload' | 'Catalog' };
        usage: { kind: string; id: string; title: string; where: string }[];
        folder: string;
      }>('cms/media/' + id),
    enabled: !!id,
    retry: false,
  });
export const useScheduleDetail = (id: string) =>
  useQuery({
    queryKey: [...key, 'schedule', id],
    queryFn: () =>
      get<{
        schedule: import('../types/domain').Schedule;
        conflict: boolean;
        history: import('../types/domain').Schedule[];
        activity: import('../types/domain').Activity[];
      }>('cms/schedules/' + id),
    enabled: !!id,
    retry: false,
  });
export type Preview<T> = {
  kind: Kind;
  mode: string;
  at: string;
  id: string;
  title: string;
  resolved: T | null;
  hidden: string;
};
export const usePreviewEntry = <T>(
  id: string,
  mode: 'draft' | 'published',
  at: string,
  device: Device,
  version?: number,
) =>
  useQuery({
    queryKey: [...key, 'preview', id, mode, at, device, version ?? 0],
    queryFn: () =>
      get<Preview<T>>(
        'cms/preview/' +
          id +
          '?' +
          new URLSearchParams({
            mode,
            at,
            device,
            ...(version ? { version: String(version) } : {}),
          }),
      ),
    enabled: !!id,
    placeholderData: keepPreviousData,
  });
export const usePreviewHomepage = (mode: 'draft' | 'published', at: string, device: Device) =>
  useQuery({
    queryKey: [...key, 'preview', 'homepage', mode, at, device],
    queryFn: () =>
      get<RHomepage>('cms/preview/homepage?' + new URLSearchParams({ mode, at, device })),
    placeholderData: keepPreviousData,
  });
/** Unsaved homepage sections, resolved without saving. The server keeps nothing. */
export const usePreviewSections = (sections: unknown, at: string, device: Device) =>
  useQuery({
    queryKey: [...key, 'preview', 'sections', JSON.stringify(sections), at, device],
    queryFn: () => post<RHomepage>('cms/preview/homepage-draft', { sections, at, device }),
    placeholderData: keepPreviousData,
    retry: false,
  });
export const usePreviewShell = (mode: 'draft' | 'published', at: string, device: Device) =>
  useQuery({
    queryKey: [...key, 'preview', 'shell', mode, at, device],
    queryFn: () =>
      get<{ menus: RMenu[]; footer: RFooter | null; announcements: RBanner[] }>(
        'cms/preview/shell?' + new URLSearchParams({ mode, at, device }),
      ),
    placeholderData: keepPreviousData,
  });
export const validateContent = (input: { kind: Kind; id?: string; data: unknown }) =>
  post<Validation>('cms/content/validate', input);
export const resolveRedirect = (path: string) =>
  post<{ chain: string[]; final: string; hops: number; loop: boolean; note: string }>(
    'cms/redirects/resolve',
    { path },
  );
export const useSettings = () =>
  useQuery({ queryKey: [...key, 'settings'], queryFn: () => get<Settings>('cms/settings') });

const plural = (k: Kind) => apiPaths[k];
export function route(c: Command): ['POST' | 'PATCH' | 'DELETE', string] {
  switch (c.action) {
    case 'save':
      if (c.kind === 'homepage' || c.kind === 'footer') return ['PATCH', plural(c.kind) + '/draft'];
      return c.id
        ? ['PATCH', plural(c.kind) + '/' + encodeURIComponent(c.id)]
        : ['POST', plural(c.kind)];
    case 'publish':
      return c.id === 'homepage' || c.id === 'footer'
        ? ['POST', 'cms/' + c.id + '/publish']
        : ['POST', 'cms/content/publish'];
    case 'unpublish':
      return ['POST', 'cms/content/unpublish'];
    case 'restore':
      return ['POST', 'cms/content/restore-version'];
    case 'review':
    case 'approve':
    case 'archive':
    case 'delete':
    case 'duplicate':
      return ['POST', 'cms/content/' + c.action];
    case 'schedule':
      return ['POST', 'cms/schedules'];
    case 'scheduleEdit':
      return ['PATCH', 'cms/schedules/' + encodeURIComponent(c.id)];
    case 'scheduleCancel':
      return ['POST', 'cms/schedules/' + encodeURIComponent(c.id) + '/cancel'];
    case 'simulate':
      return [
        'POST',
        c.id ? 'cms/schedules/' + encodeURIComponent(c.id) + '/simulate' : 'cms/schedules/simulate',
      ];
    case 'mediaCreate':
      return ['POST', 'cms/media'];
    case 'mediaUpdate':
      return ['PATCH', 'cms/media/' + encodeURIComponent(c.id)];
    case 'mediaDelete':
      return ['DELETE', 'cms/media/' + encodeURIComponent(c.id)];
    case 'folderSave':
      return ['POST', 'cms/media/folders'];
    case 'folderDelete':
      return ['DELETE', 'cms/media/folders/' + encodeURIComponent(c.id)];
    case 'seoSave':
      return ['PATCH', 'cms/seo/' + encodeURIComponent(c.data.entityType + ':' + c.data.entityId)];
    case 'redirectSave':
      return c.id
        ? ['PATCH', 'cms/redirects/' + encodeURIComponent(c.id)]
        : ['POST', 'cms/redirects'];
    case 'blogCategorySave':
      return ['POST', 'cms/blog-categories'];
    case 'settings':
      return ['PATCH', 'cms/settings'];
  }
}
export function send(c: Command) {
  const [method, path] = route(c);
  return apiRequest<{ id: string }>(base + path, { method, body: JSON.stringify(c) });
}
export function useSend(quiet = false) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (r, c) => {
      // The file leaves the browser store only after the record was allowed to go.
      if (c.action === 'mediaDelete') void removeProductImage(r.id);
      if (!quiet) toast.success('Content records updated');
      // The storefront preview, the dashboard and the lists all read CMS records.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
