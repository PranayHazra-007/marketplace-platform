import type { Cell, Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { dayKey, dayNumber, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { check } from '@/modules/admin/orders/shared/domain';
import {
  kindNames,
  kindPaths,
  type Banner,
  type Config,
  type Entry,
  type EntryDetail,
  type Issue,
  type Kind,
  type MediaAsset,
  type Schedule,
  type Seo,
  type Store,
  type SeoType,
} from '@/modules/admin/cms/shared/types/domain';
import { now } from './clock';
import { mediaUsage } from './cms-actions';
import { context, effectiveOf, snapshotOf, validate, type Ctx } from './cms-resolve';
import { readCms } from './cms-store';
import { readCategories } from './categories';
import { storedPromotions } from './promotion-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const localDay = (at: string) => (at ? todayKey(new Date(at)) : '');
const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (at: string) => {
  if (!at) return '';
  const d = new Date(at);
  return todayKey(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const mb = (bytes: number) => Math.round((bytes / 1_048_576) * 100) / 100;

function finish(
  rows: Row[],
  f: Filters,
  more: Partial<Result> = {},
  fallback = '',
  down = true,
): Result {
  const sorted = !!f.sort && !!rows[0] && f.sort in rows[0].values;
  const key = sorted ? f.sort : fallback;
  const direction = sorted ? (f.dir === 'asc' ? 1 : -1) : down ? -1 : 1;
  if (key)
    rows.sort((a, b) => {
      const x = a.values[key] ?? '';
      const y = b.values[key] ?? '';
      if (typeof x !== typeof y) return typeof x === 'number' ? -1 : 1;
      return direction * (x < y ? -1 : x > y ? 1 : 0);
    });
  const size = f.view === 'Grid' ? 24 : 15;
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * size;
  return {
    rows: f.export ? rows : rows.slice(offset, offset + size),
    total: rows.length,
    summary: {},
    options: {},
    charts: {},
    panels: {},
    ...more,
  };
}
const updatedIn = (at: string, f: Filters) =>
  (!f.from || localDay(at) >= f.from) && (!f.to || localDay(at) <= f.to);

// Entries

const select = (e: Entry, ctx: Ctx) => {
  const live = effectiveOf(ctx.s, e, ctx.at);
  return {
    live,
    pending: ctx.s.schedules.find((x) => x.entryId === e.id && x.status === 'Pending'),
  };
};
const titleCell = (e: Entry) => e.title;
const firstImage = (ctx: Ctx, e: Entry) => {
  const d = e.draft as unknown as Record<string, string>;
  return ctx.media(d.desktopImage ?? d.featuredImage ?? '');
};
const devicesOf = (b: Banner) => (b.devices.length === 3 ? 'All devices' : b.devices.join(', '));
function entryRow(ctx: Ctx, e: Entry): Row {
  const { live, pending } = select(e, ctx);
  const common = {
    Status: e.status,
    Visibility: live,
    Version: 'v' + e.latest + (e.publishedVersion !== null ? ' · live v' + e.publishedVersion : ''),
    Updated: stamp(e.updatedAt),
  };
  const d = e.draft as never;
  let values: Record<string, Cell>;
  switch (e.kind) {
    case 'banner': {
      const b = d as Banner;
      values = {
        Banner: e.title,
        Code: e.key,
        Placement: b.placement,
        Devices: devicesOf(b),
        Order: b.order,
        'Start Date': stamp(b.from),
        'End Date': stamp(b.to),
        Campaign: storedPromotions().campaigns.find((c) => c.id === b.campaignId)?.name ?? '—',
        ...common,
      };
      break;
    }
    case 'slider': {
      const x = e.draft as Contents['slider'];
      values = {
        Slider: e.title,
        Placement: x.placement,
        Slides: x.items.length,
        Autoplay: x.autoplay ? 'Every ' + x.interval + ' s' : 'Off',
        ...common,
      };
      break;
    }
    case 'category-collection': {
      const x = e.draft as Contents['category-collection'];
      values = {
        Collection: e.title,
        Categories: x.categoryIds.length,
        Layout: x.layout,
        ...common,
      };
      break;
    }
    case 'product-collection': {
      const x = e.draft as Contents['product-collection'];
      values = {
        Collection: e.title,
        Type: x.type,
        Layout: x.layout,
        'Maximum products': x.max,
        ...common,
      };
      break;
    }
    case 'promo-section': {
      const x = e.draft as Contents['promo-section'];
      values = {
        Section: e.title,
        Type: x.kind,
        Layout: x.layout,
        Offers: x.promotionIds.length,
        Countdown: x.countdown ? 'Yes' : 'No',
        ...common,
      };
      break;
    }
    case 'menu': {
      const x = e.draft as Contents['menu'];
      values = { Menu: e.title, Location: x.location, Items: x.items.length, ...common };
      break;
    }
    case 'page': {
      const x = e.draft as Contents['page'];
      values = {
        Page: titleCell(e),
        Slug: '/' + e.key,
        Type: x.type,
        Blocks: x.blocks.length,
        'Demo content': x.demoContent ? 'Yes' : 'No',
        ...common,
      };
      break;
    }
    case 'article': {
      const x = e.draft as Contents['article'];
      values = {
        Article: e.title,
        Slug: '/' + e.key,
        Category: ctx.s.blogCategories.find((c) => c.id === x.categoryId)?.name ?? '—',
        Tags: x.tags.join(', ') || '—',
        ...common,
      };
      break;
    }
    default:
      values = { Name: e.title, ...common };
  }
  if (pending) values.Scheduled = stamp(pending.publishAt);
  return {
    id: e.id,
    image: firstImage(ctx, e),
    index: undefined,
    context: {
      status: e.status,
      live,
      kind: e.kind,
      path: kindPaths[e.kind],
      title: e.title,
      key: e.key,
      canDelete:
        e.status === 'Draft' &&
        e.publishedVersion === null &&
        !ctx.s.versions.some((v) => v.entryId === e.id && v.publishedAt)
          ? '1'
          : '',
      published: e.publishedVersion !== null ? '1' : '',
      schedule: pending?.id ?? '',
    },
    values,
  };
}
type Contents = import('@/modules/admin/cms/shared/types/domain').Contents;
const typeOf = (e: Entry) => {
  const d = e.draft as unknown as Record<string, string>;
  return d.placement ?? d.type ?? d.kind ?? d.location ?? '';
};
export function entriesQuery(kind: Kind, f: Filters): Result {
  const ctx = context('draft', now());
  const campaign = (e: Entry) => (e.draft as unknown as { campaignId?: string }).campaignId ?? '';
  const list = ctx.s.entries.filter((e) => {
    if (e.kind !== kind) return false;
    if (f.selected && !f.selected.split(',').includes(e.id)) return false;
    if (f.status && e.status !== f.status) return false;
    if (f.visibility && effectiveOf(ctx.s, e, ctx.at) !== f.visibility) return false;
    if (f.placement && typeOf(e) !== f.placement) return false;
    if (f.type && typeOf(e) !== f.type) return false;
    if (
      f.campaign &&
      storedPromotions().campaigns.find((c) => c.id === campaign(e))?.name !== f.campaign
    )
      return false;
    if (
      f.device &&
      !((e.draft as unknown as { devices?: string[] }).devices ?? []).includes(f.device)
    )
      return false;
    if (!updatedIn(e.updatedAt, f)) return false;
    return has([e.id, e.title, e.key, typeOf(e)].join(' '), f.search);
  });
  const rows = list.map((e) => entryRow(ctx, e));
  const status = (s: string) => list.filter((e) => e.status === s).length;
  return finish(
    rows,
    f,
    {
      options: {
        campaign: storedPromotions()
          .campaigns.map((c) => c.name)
          .sort(),
      },
      summary: {
        Matching: list.length,
        Published: status('Published'),
        Draft: status('Draft'),
        Scheduled: status('Scheduled'),
      },
    },
    'Updated',
  );
}

// Media

type Asset = MediaAsset & { source: 'Upload' | 'Catalog' };
const refOk = (v: string) =>
  /^(\/product-photos\/[A-Za-z0-9._-]+|product-media:[A-Za-z0-9-]+|generated:[A-Za-z0-9:._-]+)$/.test(
    v,
  ) && v.length <= 400;
/** Product images, category images, brand logos and store assets stay where they are. They are listed, not copied. */
export function catalogAssets(ctx: Ctx): Asset[] {
  const out: Asset[] = [];
  const add = (id: string, name: string, ref: string, alt: string, folder: string) => {
    if (!ref || !refOk(ref)) return;
    out.push({
      id,
      name,
      displayName: name,
      type: 'Image',
      mime: 'image/webp',
      size: 0,
      width: 0,
      height: 0,
      duration: 0,
      ref,
      alt,
      caption: '',
      description: folder,
      folderId: '',
      tags: [folder],
      uploadedBy: 'Catalog',
      uploadedAt: '',
      updatedAt: '',
      source: 'Catalog',
    });
  };
  for (const p of ctx.raw())
    for (const m of p.media) add('cat-' + m.id, p.name, m.src, m.alt || p.name, 'Product image');
  for (const c of readCategories())
    add('cat-' + c.id, c.name, c.image ?? '', c.name, 'Category image');
  for (const b of ctx.brands().values())
    add('cat-' + b.id, b.name, b.logo ?? '', b.name + ' logo', 'Brand logo');
  for (const st of ctx.stores().values()) {
    add('cat-' + st.id + '-logo', st.name, st.logo ?? '', st.name + ' logo', 'Seller store asset');
    add(
      'cat-' + st.id + '-banner',
      st.name + ' banner',
      st.banner ?? '',
      st.name + ' banner',
      'Seller store asset',
    );
  }
  return out;
}
const mediaFormat = (m: Asset) => (m.type === 'Image' && m.width ? m.width + '×' + m.height : '—');
export function mediaQuery(f: Filters): Result {
  const ctx = context('draft', now());
  const { s } = ctx;
  const all: Asset[] = [
    ...s.media.map((m): Asset => ({ ...m, source: 'Upload' })),
    ...(f.source === 'Upload' ? [] : catalogAssets(ctx)),
  ];
  const tag = f.tag?.toLowerCase();
  const list = all.filter(
    (m) =>
      (!f.type || m.type === f.type) &&
      (!f.source || m.source === f.source) &&
      (!f.folder || m.folderId === f.folder) &&
      (!tag || m.tags.some((t) => t.toLowerCase() === tag)) &&
      (!f.size ||
        (f.size === 'Under 1 MB'
          ? m.size < 1_048_576
          : f.size === '1 to 5 MB'
            ? m.size >= 1_048_576 && m.size < 5_242_880
            : m.size >= 5_242_880)) &&
      (!f.selected || f.selected.split(',').includes(m.id)) &&
      (!m.uploadedAt || updatedIn(m.uploadedAt, f)) &&
      has([m.name, m.displayName, m.alt, m.tags.join(' ')].join(' '), f.search),
  );
  const rows = list.map((m): Row => ({
    id: m.id,
    image: m.type === 'Image' ? m.ref : undefined,
    context: {
      source: m.source,
      type: m.type,
      ref: m.ref,
      mime: m.mime,
      alt: m.alt,
      name: m.displayName,
      used: m.source === 'Upload' ? String(mediaUsage(s, m.id).length) : '',
    },
    values: {
      Media: m.displayName,
      Type: m.type,
      Source: m.source,
      Dimensions: mediaFormat(m),
      'Size (MB)': m.source === 'Upload' ? mb(m.size) : 0,
      Folder:
        s.folders.find((x) => x.id === m.folderId)?.name ??
        (m.source === 'Catalog' ? m.description : '—'),
      Tags: m.tags.join(', ') || '—',
      'Used in': m.source === 'Upload' ? mediaUsage(s, m.id).length : 0,
      Uploaded: stamp(m.uploadedAt),
    },
  }));
  const used = s.media.reduce((n, m) => n + m.size, 0);
  return finish(
    rows,
    f,
    {
      options: {
        tag: [...new Set(all.flatMap((m) => m.tags))].sort(),
        folder: s.folders.map((x) => x.id),
      },
      summary: {
        Assets: list.length,
        Uploaded: s.media.length,
        'Storage used (MB)': mb(used),
        'Warning at (MB)': s.settings.storageWarningMb,
      },
    },
    'Uploaded',
  );
}
export function mediaDetail(id: string) {
  const ctx = context('draft', now());
  const asset = ctx.s.media.find((m) => m.id === id) ?? catalogAssets(ctx).find((m) => m.id === id);
  check(asset, 'Media not found.');
  const upload = 'uploadedAt' in asset && asset.uploadedBy !== 'Catalog';
  const used = upload
    ? mediaUsage(ctx.s, id)
    : ctx.s.entries
        .filter((e) => JSON.stringify(e.draft).includes(asset.ref))
        .map((e) => ({ kind: e.kind, id: e.id, title: e.title, where: 'Draft' }));
  return {
    asset: { ...asset, source: upload ? 'Upload' : 'Catalog' },
    usage: used,
    folder: ctx.s.folders.find((x) => x.id === asset.folderId)?.name ?? '',
  };
}

// SEO

type Candidate = {
  type: SeoType;
  id: string;
  name: string;
  key: string;
  title: string;
  description: string;
  image: string;
  altMissing: boolean;
  inherited: boolean;
  path: string;
};
function seoCandidates(ctx: Ctx): Candidate[] {
  const { s } = ctx;
  const out: Candidate[] = [
    {
      type: 'Homepage',
      id: 'homepage',
      name: 'Homepage',
      key: '',
      title: '',
      description: '',
      image: '',
      altMissing: false,
      inherited: false,
      path: '/',
    },
  ];
  for (const e of s.entries) {
    if (e.status === 'Archived') continue;
    if (e.kind === 'page' || e.kind === 'article') {
      const d = e.draft as Contents['page'];
      const img = d.featuredImage;
      out.push({
        type: e.kind === 'page' ? 'CMS Page' : 'Blog Article',
        id: e.id,
        name: e.title,
        key: e.key,
        title: '',
        description:
          (d as { shortDescription?: string }).shortDescription ??
          (e.draft as Contents['article']).excerpt ??
          '',
        image: img,
        altMissing: !!img && !ctx.mediaAsset(img)?.alt && !img.startsWith('/'),
        inherited: false,
        path: (e.kind === 'page' ? '/pages/' : '/blog/') + e.key,
      });
    }
  }
  for (const p of ctx.raw())
    if (p.approval === 'approved' && p.publication === 'published')
      out.push({
        type: 'Product',
        id: p.id,
        name: p.name,
        key: p.seoSlug || p.slug,
        title: p.metaTitle,
        description: p.metaDescription,
        image: p.socialImage ?? '',
        altMissing: p.media.some((m) => !m.alt),
        inherited: true,
        path: '/products/' + (p.seoSlug || p.slug),
      });
  for (const c of readCategories())
    out.push({
      type: 'Category',
      id: c.id,
      name: c.name,
      key: c.slug,
      title: c.metaTitle,
      description: c.metaDescription,
      image: '',
      altMissing: false,
      inherited: true,
      path: '/category/' + c.slug,
    });
  for (const b of ctx.brands().values())
    out.push({
      type: 'Brand',
      id: b.id,
      name: b.name,
      key: b.slug,
      title: b.metaTitle,
      description: b.metaDescription,
      image: '',
      altMissing: false,
      inherited: false,
      path: '/brands/' + b.slug,
    });
  for (const st of ctx.stores().values())
    out.push({
      type: 'Seller Storefront',
      id: st.sellerId,
      name: st.name,
      key: st.slug,
      title: st.metaTitle,
      description: st.metaDescription,
      image: '',
      altMissing: false,
      inherited: true,
      path: '/stores/' + st.slug,
    });
  for (const c of storedPromotions().campaigns)
    out.push({
      type: 'Promotional Campaign',
      id: c.id,
      name: c.name,
      key: c.code.toLowerCase(),
      title: '',
      description: c.description,
      image: '',
      altMissing: false,
      inherited: false,
      path: '/campaigns/' + c.code.toLowerCase(),
    });
  return out;
}
export const seoOf = (s: Store, type: string, id: string): Seo | undefined =>
  s.seo.find((o) => o.entityType === type && o.entityId === id);
export function seoQuery(f: Filters): Result {
  const ctx = context('draft', now());
  const { s } = ctx;
  const all = seoCandidates(ctx);
  const resolved = all.map((c) => {
    const o = seoOf(s, c.type, c.id);
    const title = o?.title || c.title;
    const description = o?.description || c.description;
    return { c, o, title, description };
  });
  const count = (key: 'title' | 'description', v: string, type: string) =>
    v ? resolved.filter((x) => x[key] === v && x.c.type === type).length : 0;
  const keyCount = (type: string, k: string) =>
    k ? all.filter((x) => x.type === type && x.key === k).length : 0;
  const rows = resolved.map(({ c, o, title, description }): Row => {
    const issues: string[] = [];
    if (!title) issues.push('Missing meta title');
    if (!description) issues.push('Missing meta description');
    if (count('title', title, c.type) > 1) issues.push('Duplicate meta title');
    if (count('description', description, c.type) > 1) issues.push('Duplicate meta description');
    if (keyCount(c.type, c.key) > 1) issues.push('Duplicate slug');
    if (c.altMissing) issues.push('Image without alt text');
    if (o?.canonical && !/^(\/|https:\/\/)/.test(o.canonical))
      issues.push('Invalid canonical address');
    return {
      id: c.type + ':' + c.id,
      context: {
        type: c.type,
        entityId: c.id,
        inherited: c.inherited ? '1' : '',
        path: c.path,
        issues: String(issues.length),
        seo: o ? JSON.stringify(o) : '',
        name: c.name,
      },
      values: {
        Entity: c.name,
        Type: c.type,
        Path: c.path,
        'Meta title': title || '—',
        'Meta description': description ? description.slice(0, 80) : '—',
        Indexing: o
          ? o.index
            ? 'Index'
            : 'Noindex'
          : s.settings.defaultIndex
            ? 'Index (default)'
            : 'Noindex (default)',
        Issues: issues.length,
        Detail: issues.join(', ') || 'None',
        Updated: stamp(o?.updatedAt ?? ''),
      },
    };
  });
  const list = rows.filter(
    (r) =>
      (!f.entityType || r.values.Type === f.entityType) &&
      (!f.issue ||
        (f.issue === 'Has issues'
          ? Number(r.values.Issues) > 0
          : String(r.values.Detail).includes(f.issue))) &&
      has(Object.values(r.values).join(' '), f.search),
  );
  if (f.view === 'Sitemap') {
    const live = list.filter((r) => !String(r.values.Indexing).startsWith('Noindex'));
    return finish(
      live.map((r) => ({
        id: r.id,
        values: { Path: r.values.Path, Type: r.values.Type, Entity: r.values.Entity },
      })),
      f,
      { summary: { 'Sitemap entries (preview)': live.length } },
      'Path',
      false,
    );
  }
  const count2 = (text: string) =>
    rows.filter((r) => String(r.values.Detail).includes(text)).length;
  return finish(
    list,
    f,
    {
      summary: {
        Records: list.length,
        'Missing titles': count2('Missing meta title'),
        'Missing descriptions': count2('Missing meta description'),
        Duplicates: count2('Duplicate'),
        'Image alt gaps': count2('alt'),
      },
      options: {},
    },
    'Issues',
  );
}

// Schedules, activity, issues, redirects

const conflictsOf = (s: Store) => {
  const pending = s.schedules.filter((x) => x.status === 'Pending');
  const bad = new Set<string>();
  for (const a of pending)
    for (const b of pending) {
      if (a.id >= b.id) continue;
      const ea = s.entries.find((e) => e.id === a.entryId);
      const eb = s.entries.find((e) => e.id === b.entryId);
      const same =
        a.kind === b.kind &&
        (a.kind === 'homepage' || a.kind === 'footer' || (ea?.key && ea.key === eb?.key));
      const overlap =
        a.publishAt < (b.unpublishAt || '9999') && b.publishAt < (a.unpublishAt || '9999');
      if (same && overlap) {
        bad.add(a.id);
        bad.add(b.id);
      }
    }
  return bad;
};
export function schedulesQuery(f: Filters): Result {
  const { s } = readCmsCtx();
  const bad = conflictsOf(s);
  const rows = s.schedules
    .filter(
      (x) =>
        (!f.status || x.status === f.status) &&
        (!f.type || kindNames[x.kind] === f.type) &&
        updatedIn(x.publishAt, f) &&
        has([x.id, x.title, x.entryId].join(' '), f.search),
    )
    .map((x): Row => ({
      id: x.id,
      context: { entryId: x.entryId, kind: x.kind, path: kindPaths[x.kind], status: x.status },
      values: {
        Schedule: x.id,
        Content: x.title,
        Type: kindNames[x.kind],
        Version: 'v' + x.version,
        'Publish at': stamp(x.publishAt),
        'Unpublish at': stamp(x.unpublishAt) || '—',
        'Time zone': x.timeZone,
        Status: x.status,
        Conflict: bad.has(x.id) ? 'Yes' : 'No',
        Created: stamp(x.createdAt),
        Executed: stamp(x.executedAt) || '—',
      },
    }));
  const count = (st: string) => s.schedules.filter((x) => x.status === st).length;
  return finish(
    rows,
    f,
    {
      summary: {
        Pending: count('Pending'),
        Executed: count('Executed'),
        Failed: count('Failed'),
        Conflicts: bad.size,
      },
    },
    'Publish at',
    false,
  );
}
const readCmsCtx = () => ({ s: readCms() });
export function activityQuery(f: Filters): Result {
  const { s } = readCmsCtx();
  const rows = s.activity
    .filter(
      (a) =>
        (!f.type || a.entityType === f.type) &&
        (!f.from || localDay(a.date) >= f.from) &&
        (!f.to || localDay(a.date) <= f.to) &&
        (!f.entityId || a.entityId === f.entityId) &&
        has([a.type, a.description, a.entityId, a.entityType].join(' '), f.search),
    )
    .map((a): Row => ({
      id: a.id,
      values: {
        Event: a.type,
        Type: a.entityType,
        Record: a.entityId,
        Details: a.description || '—',
        Before: a.previous || '—',
        After: a.next || '—',
        By: a.by,
        Date: stamp(a.date),
      },
    }));
  return finish(
    rows,
    f,
    { options: { type: [...new Set(s.activity.map((a) => a.entityType))].sort() } },
    'Date',
  );
}
export function redirectsQuery(f: Filters): Result {
  const { s } = readCmsCtx();
  const rows = s.redirects
    .filter(
      (r) =>
        (!f.status || (r.active ? 'Active' : 'Inactive') === f.status) &&
        has([r.source, r.destination].join(' '), f.search),
    )
    .map((r): Row => ({
      id: r.id,
      context: { active: r.active ? '1' : '' },
      values: {
        Source: r.source,
        Destination: r.destination,
        Type: r.type,
        Status: r.active ? 'Active' : 'Inactive',
        Updated: stamp(r.updatedAt),
      },
    }));
  return finish(rows, f, { summary: { Redirects: rows.length } }, 'Updated');
}
export function allIssues(ctx: Ctx): { e: Entry; issues: Issue[] }[] {
  return ctx.s.entries
    .filter((e) => e.status !== 'Archived')
    .map((e) => ({
      e,
      issues: (() => {
        const v = validate(ctx, e.kind, e.draft, e.id);
        return [...v.errors, ...v.warnings];
      })(),
    }))
    .filter((x) => x.issues.length);
}
export function issuesQuery(f: Filters): Result {
  const ctx = context('draft', now());
  const rows = allIssues(ctx).flatMap(({ e, issues }) =>
    issues.map((i, n): Row => ({
      id: e.id + ':' + n,
      context: { kind: e.kind, path: kindPaths[e.kind], entryId: e.id },
      values: {
        Content: e.title,
        Type: kindNames[e.kind],
        Severity: i.severity === 'error' ? 'Error' : 'Warning',
        Field: i.path || '—',
        Problem: i.message,
      },
    })),
  );
  const list = rows.filter(
    (r) =>
      (!f.severity || r.values.Severity === f.severity) &&
      (!f.type || r.values.Type === f.type) &&
      has(Object.values(r.values).join(' '), f.search),
  );
  return finish(
    list,
    f,
    {
      summary: {
        Issues: list.length,
        Errors: list.filter((r) => r.values.Severity === 'Error').length,
        Warnings: list.filter((r) => r.values.Severity === 'Warning').length,
      },
    },
    'Severity',
    false,
  );
}

// Overview

export function overview(f: Filters): Result {
  const ctx = context('draft', now());
  const { s } = ctx;
  const live = context('published', now());
  const of = (k: Kind) => s.entries.filter((e) => e.kind === k);
  const pages = of('page').filter((e) => e.status !== 'Archived');
  const visible = (e: Entry) => effectiveOf(s, e, ctx.at) === 'Visible';
  const issues = allIssues(ctx);
  const home = s.entries.find((e) => e.id === 'homepage');
  const homeDraft = (home?.draft as Contents['homepage'] | undefined)?.sections ?? [];
  const homeLive = (home && (snapshotOf(s, home) as Contents['homepage'] | null))?.sections ?? [];
  const slides = of('slider')
    .filter(visible)
    .reduce(
      (n, e) => n + (snapshotOf(s, e) as Contents['slider']).items.filter((i) => i.enabled).length,
      0,
    );
  const size = s.media.reduce((n, m) => n + m.size, 0);
  const summary: Result['summary'] = {
    'Total CMS Pages': pages.length,
    'Published Pages': pages.filter((e) => e.publishedVersion !== null).length,
    'Draft Pages': pages.filter((e) => e.status === 'Draft').length,
    'Active Banners': of('banner').filter(visible).length,
    'Active Hero Slides': slides,
    'Scheduled Content': s.schedules.filter((x) => x.status === 'Pending').length,
    'Homepage Sections': homeLive.length + ' live · ' + homeDraft.length + ' draft',
    'Total Blog Articles': of('article').filter((e) => e.status !== 'Archived').length,
    'Media Assets': s.media.length,
    'Media Storage Usage': mb(size) + ' MB of ' + s.settings.storageWarningMb + ' MB',
    'Pending Content Reviews': s.entries.filter((e) => e.status === 'Pending Review').length,
    'Content Requiring Attention': issues.length,
  };
  const charts: Result['charts'] = {
    'Content publishing trends': {},
    'Content status distribution': {},
    'Media type distribution': {},
    'Content by module': {},
  };
  if (f.from && f.to)
    for (let d = dayNumber(f.from); d <= dayNumber(f.to); d++)
      charts['Content publishing trends'][dayKey(d)] = 0;
  for (const a of s.activity) {
    const day = localDay(a.date);
    if (a.type === 'Content Published' && day in charts['Content publishing trends'])
      charts['Content publishing trends'][day]++;
  }
  for (const e of s.entries) {
    charts['Content status distribution'][e.status] =
      (charts['Content status distribution'][e.status] ?? 0) + 1;
    charts['Content by module'][kindNames[e.kind]] =
      (charts['Content by module'][kindNames[e.kind]] ?? 0) + 1;
  }
  for (const m of s.media)
    charts['Media type distribution'][m.type] =
      (charts['Media type distribution'][m.type] ?? 0) + 1;
  const item = (id: string, name: string, detail: string, path: string): Row => ({
    id,
    context: { path },
    values: { Record: name, Detail: detail },
  });
  const soon = new Date(Date.parse(ctx.at) + 14 * 86_400_000).toISOString();
  const expiring = s.entries
    .filter(
      (e) =>
        ['banner', 'promo-section', 'product-collection', 'category-collection'].includes(e.kind) &&
        e.publishedVersion !== null,
    )
    .flatMap((e) => {
      const to = (snapshotOf(s, e) as { to?: string }).to ?? '';
      return to && to > ctx.at && to < soon
        ? [item(e.id, e.title, 'Ends ' + stamp(to), kindPaths[e.kind])]
        : [];
    });
  const panels: Result['panels'] = {
    'Homepage Configuration Summary': [
      item(
        'homepage',
        'Published homepage',
        home?.publishedVersion !== null && home
          ? 'Version ' + home.publishedVersion + ' · ' + homeLive.length + ' sections'
          : 'Not published',
        'homepage',
      ),
      item(
        'homepage-draft',
        'Draft homepage',
        'Version ' +
          (home?.latest ?? 0) +
          ' · ' +
          homeDraft.length +
          ' sections' +
          (home && home.publishedVersion !== home.latest ? ' · unpublished changes' : ''),
        'homepage',
      ),
    ],
    'Recently Updated Content': s.entries
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6)
      .map((e) =>
        item(
          e.id,
          e.title,
          kindNames[e.kind] + ' · ' + e.status + ' · ' + stamp(e.updatedAt),
          kindPaths[e.kind],
        ),
      ),
    'Active Promotional Banners': of('banner')
      .filter(visible)
      .filter((e) => (e.draft as Banner).placement !== 'Header Announcement Bar')
      .slice(0, 6)
      .map((e) => item(e.id, e.title, (e.draft as Banner).placement, 'banners')),
    'Upcoming Publishing Schedules': s.schedules
      .filter((x) => x.status === 'Pending')
      .sort((a, b) => a.publishAt.localeCompare(b.publishAt))
      .slice(0, 6)
      .map((x) =>
        item(x.id, x.title, kindNames[x.kind] + ' · ' + stamp(x.publishAt), 'publishing'),
      ),
    'Expiring Promotional Content': expiring.slice(0, 6),
    'Recent Media Uploads': s.media
      .slice(0, 6)
      .map((m) => item(m.id, m.displayName, m.type + ' · ' + mb(m.size) + ' MB', 'media')),
    'Content With Missing References': issues
      .filter((x) => x.issues.some((i) => i.severity === 'error'))
      .slice(0, 6)
      .map(({ e, issues: list }) =>
        item(e.id, e.title, list.find((i) => i.severity === 'error')!.message, kindPaths[e.kind]),
      ),
    'SEO Issues': (() => {
      const r = seoQuery({ issue: 'Has issues', export: '1' });
      return r.rows
        .slice(0, 6)
        .map((x) => item(x.id, String(x.values.Entity), String(x.values.Detail), 'seo'));
    })(),
    'Recent CMS Activities': s.activity
      .slice(0, 6)
      .map((a) => item(a.id, a.type, a.description + ' · ' + stamp(a.date), 'activity')),
  };
  void live;
  return {
    rows: Object.entries(summary).map(([Metric, Value]) => ({
      id: Metric,
      values: { Metric, Value },
    })),
    total: 12,
    summary,
    charts,
    panels,
    options: {},
  };
}

// Details and configuration

export function entryDetail(id: string, kind?: Kind): EntryDetail {
  const ctx = context('draft', now());
  const e = ctx.s.entries.find((x) => x.id === id);
  check(e && (!kind || e.kind === kind), 'Content not found.');
  const needle = '"' + id + '"';
  const usedBy = ctx.s.entries
    .filter((x) => x.id !== id && JSON.stringify(x.draft).includes(needle))
    .map((x) => ({ kind: x.kind, id: x.id, title: x.title }));
  return {
    entry: e,
    published: snapshotOf(ctx.s, e) as never,
    versions: ctx.s.versions
      .filter((v) => v.entryId === id)
      .sort((a, b) => b.number - a.number)
      .map(({ snapshot, ...v }) => (void snapshot, v)),
    effective: effectiveOf(ctx.s, e, ctx.at),
    validation: validate(ctx, e.kind, e.draft, e.id),
    usedBy,
    schedule: ctx.s.schedules.find((x) => x.entryId === id && x.status === 'Pending') ?? null,
    activity: ctx.s.activity.filter((a) => a.entityId === id).slice(0, 50),
    seo:
      e.kind === 'page'
        ? (seoOf(ctx.s, 'CMS Page', id) ?? null)
        : e.kind === 'article'
          ? (seoOf(ctx.s, 'Blog Article', id) ?? null)
          : e.kind === 'homepage'
            ? (seoOf(ctx.s, 'Homepage', 'homepage') ?? null)
            : null,
  };
}
export const versionSnapshot = (entryId: string, number: number) => {
  const { s } = readCmsCtx();
  const v = s.versions.find((x) => x.entryId === entryId && x.number === number);
  check(v, 'That version no longer exists.');
  return { version: { ...v, snapshot: undefined }, snapshot: v.snapshot };
};
export function scheduleDetail(id: string) {
  const { s } = readCmsCtx();
  const x = s.schedules.find((y) => y.id === id);
  check(x, 'Schedule not found.');
  const history = s.schedules
    .filter((y) => y.entryId === x.entryId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    schedule: x as Schedule,
    conflict: conflictsOf(s).has(id),
    history,
    activity: s.activity.filter((a) => a.entityId === x.entryId).slice(0, 20),
  };
}
export function cmsConfig(): Config {
  const ctx = context('draft', now());
  const { s } = ctx;
  const rows = ctx.raw().map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.seoSlug || p.slug,
    sellerId: p.sellerId ?? '',
    categoryId: p.categoryId,
    brandId: p.brandId ?? '',
    image: [...p.media].sort((a, b) => a.order - b.order)[0]?.src ?? '',
    eligible: p.approval === 'approved' && p.publication === 'published',
  }));
  const cats = ctx.categories();
  return {
    settings: s.settings,
    products: rows,
    categories: [...cats.values()]
      .filter((c) => c.id)
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        path: c.path,
        parentId: c.parentId,
        visible: c.visible,
        image: c.image,
      })),
    brands: [...ctx.brands().values()].map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      active: b.active,
    })),
    sellers: [...ctx.sellers().values()].map((x) => ({
      id: x.id,
      name: x.store,
      slug: ctx.stores().get(x.id)?.slug ?? '',
      active: x.active,
    })),
    campaigns: storedPromotions().campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      status: c.status,
    })),
    promotions: storedPromotions().promotions.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      status: p.status,
      type: p.benefit.type,
    })),
    entries: s.entries.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      key: e.key,
      status: e.status,
      effective: effectiveOf(s, e, ctx.at),
    })),
    media: s.media,
    folders: s.folders,
    blogCategories: s.blogCategories,
  };
}
export function dashboardPulse(range: { from: string; to: string }) {
  const { s } = readCmsCtx();
  const ctx = context('published', now(), undefined, s);
  const active = s.entries.filter(
    (e) => e.kind === 'banner' && effectiveOf(s, e, ctx.at) === 'Visible',
  ).length;
  return {
    activeBanners: active,
    scheduled: s.schedules.filter((x) => x.status === 'Pending').length,
    reviews: s.entries.filter((e) => e.status === 'Pending Review'),
    published: s.activity.filter(
      (a) =>
        a.type === 'Content Published' &&
        localDay(a.date) >= range.from &&
        localDay(a.date) <= range.to,
    ).length,
    activity: s.activity.filter((a) =>
      [
        'Content Published',
        'Content Scheduled',
        'Content Unpublished',
        'Content Review Requested',
        'Content Approved',
      ].includes(a.type),
    ),
  };
}
void dayKey;
