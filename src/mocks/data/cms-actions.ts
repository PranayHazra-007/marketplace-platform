import {
  authors,
  commandSchema,
  contentSchemas,
  kindNames,
  kinds,
  reservedPaths,
  safeExternal,
  safeInternal,
  unsafeMarkup,
  type Block,
  type Command,
  type Contents,
  type Entry,
  type Kind,
  type Schedule,
  type Store,
  type Version,
} from '@/modules/admin/cms/shared/types/domain';
import { sanitizeRich } from '@/modules/admin/cms/shared/utils/rich';
import { check } from '@/modules/admin/orders/shared/domain';
import { now } from './clock';
import { context, snapshotOf, validate } from './cms-resolve';
import { storedCms, saveCms } from './cms-store';

const actor = 'Super Admin';
const prefixes: Record<Kind, string> = {
  homepage: 'HOME',
  banner: 'BNR',
  slider: 'SLD',
  'category-collection': 'CCL',
  'product-collection': 'PCL',
  'promo-section': 'PRS',
  menu: 'MNU',
  footer: 'FTR',
  page: 'PGE',
  article: 'ART',
};
const uid = (s: Store, prefix: string) => prefix + '-' + ++s.sequence;
const singleton = (k: Kind) => k === 'homepage' || k === 'footer';

export function note(
  s: Store,
  entityType: string,
  entityId: string,
  type: string,
  description = '',
  previous = '',
  next = '',
) {
  s.activity.unshift({
    id: uid(s, 'CAC'),
    entityType,
    entityId,
    type,
    description,
    previous,
    next,
    by: actor,
    date: now(),
  });
}
function meta(kind: Kind, d: unknown): { title: string; key: string } {
  const x = d as Record<string, string>;
  switch (kind) {
    case 'homepage':
      return { title: 'Homepage', key: '' };
    case 'footer':
      return { title: 'Footer', key: '' };
    case 'banner':
      return { title: x.name, key: x.code };
    case 'page':
    case 'article':
      return { title: x.title, key: x.slug };
    default:
      return { title: x.name, key: '' };
  }
}
/** Rich text is refused when it holds script-like markup, and stored after the sanitiser otherwise. */
function clean<K extends Kind>(kind: K, data: Contents[K]): Contents[K] {
  const blocks = (list: Block[]) =>
    list.map((b): Block => {
      if (b.type === 'rich') {
        check(
          !unsafeMarkup.test(b.html),
          'Rich text contains script, unsafe embeds, event handlers or unsafe link schemes.',
        );
        return { ...b, html: sanitizeRich(b.html) };
      }
      if (b.type === 'columns')
        return {
          ...b,
          left: blocks(b.left) as typeof b.left,
          right: blocks(b.right) as typeof b.right,
        };
      return b;
    });
  if (kind === 'page' || kind === 'article') {
    const x = data as Contents['page'];
    return { ...x, blocks: blocks(x.blocks) } as Contents[K];
  }
  if (kind === 'homepage') {
    const x = data as Contents['homepage'];
    return {
      sections: x.sections.map((y) => {
        if (y.type !== 'rich-text') return y;
        check(
          !unsafeMarkup.test(y.config.html),
          'Rich text contains script, unsafe embeds, event handlers or unsafe link schemes.',
        );
        return { ...y, config: { html: sanitizeRich(y.config.html) } };
      }),
    } as Contents[K];
  }
  return data;
}
const find = (s: Store, id: string) => {
  const e = s.entries.find((x) => x.id === id);
  check(e, 'Content not found.');
  return e;
};
const versionOf = (s: Store, e: Entry, n: number) =>
  s.versions.find((v) => v.entryId === e.id && v.number === n);
const stamp = () => now();

/** Pages that live navigation or the footer use cannot be taken away. */
function guardPage(s: Store, e: Entry) {
  if (e.kind !== 'page') return;
  const users = s.entries.filter(
    (x) =>
      (x.kind === 'menu' || x.kind === 'footer') &&
      x.publishedVersion !== null &&
      JSON.stringify(snapshotOf(s, x)).includes('"' + e.id + '"'),
  );
  check(
    !users.length,
    'This page is used by published ' +
      users.map((u) => u.title).join(', ') +
      '. Remove those links first.',
  );
}
function cancelSchedules(s: Store, e: Entry, why: string) {
  for (const x of s.schedules.filter((y) => y.entryId === e.id && y.status === 'Pending')) {
    x.status = 'Cancelled';
    x.error = why;
    note(s, kindNames[e.kind], e.id, 'Schedule Cancelled', why);
  }
}
const prune = (s: Store, e: Entry) => {
  const mine = s.versions.filter((v) => v.entryId === e.id).sort((a, b) => b.number - a.number);
  const keep = new Set<number>([
    e.publishedVersion ?? -1,
    ...s.schedules
      .filter((x) => x.entryId === e.id && x.status === 'Pending')
      .map((x) => x.version),
  ]);
  const drop = mine.filter(
    (v, i) => i >= s.settings.versionRetention && !keep.has(v.number) && !v.publishedAt,
  );
  if (drop.length) s.versions = s.versions.filter((v) => !drop.includes(v));
};

export function saveEntry(
  s: Store,
  kind: Kind,
  id: string,
  input: unknown,
  revision: number | null,
  notes: string,
): Entry {
  const data = clean(
    kind,
    contentSchemas[kind].parse(input) as Contents[typeof kind],
  ) as Contents[Kind];
  const { title, key } = meta(kind, data);
  // The homepage and the footer are single records. Their first save creates them.
  const sid = singleton(kind) ? kind : id;
  let e = sid ? (singleton(kind) ? s.entries.find((x) => x.id === sid) : find(s, sid)) : undefined;
  check(!sid || e?.kind === kind || (singleton(kind) && !e), 'Content not found.');
  check(
    !e || e.status !== 'Archived',
    'Archived content is read-only. Duplicate it to continue in a new draft.',
  );
  if (e && revision !== null)
    check(e.revision === revision, 'This record was changed elsewhere. Reload it before saving.');
  if (kind === 'page' || kind === 'article') {
    check(!reservedPaths.includes(key), '"' + key + '" is a reserved path.');
    check(
      !s.entries.some(
        (x) => x.kind === kind && x.id !== e?.id && x.key === key && x.status !== 'Archived',
      ),
      'This slug is already used.',
    );
  }
  if (kind === 'banner')
    check(
      !s.entries.some((x) => x.kind === 'banner' && x.id !== e?.id && x.key === key),
      'This banner code is already in use.',
    );
  if (kind === 'article')
    check(
      authors.some((a) => a.id === (data as Contents['article']).authorId),
      'Choose an author.',
    );
  const at = stamp();
  if (e && JSON.stringify(e.draft) === JSON.stringify(data) && e.title === title) return e;
  const created = !e;
  e ??= {
    id: singleton(kind) ? kind : uid(s, prefixes[kind]),
    kind,
    title,
    key,
    status: s.settings.defaultStatus,
    draft: data,
    publishedVersion: null,
    latest: 0,
    revision: 0,
    note: '',
    createdBy: actor,
    updatedBy: actor,
    createdAt: at,
    updatedAt: at,
    publishedAt: '',
    unpublishedAt: '',
  } as Entry;
  if (created) s.entries.unshift(e);
  const previous = e.status;
  e.draft = data as never;
  e.title = title;
  e.key = key;
  e.latest += 1;
  e.revision += 1;
  e.updatedAt = at;
  e.updatedBy = actor;
  // An edit voids a review, and a scheduled release no longer matches what was approved.
  if (!created) {
    if (e.status === 'Scheduled')
      cancelSchedules(s, e, 'The content was edited after it was scheduled');
    if (
      ['Pending Review', 'Approved', 'Scheduled'].includes(e.status) ||
      (e.status === 'Published' && s.settings.requireReview)
    )
      e.status = 'Draft';
  }
  s.versions.push({
    id: uid(s, 'VER'),
    entryId: e.id,
    kind,
    number: e.latest,
    snapshot: data,
    notes,
    createdBy: actor,
    createdAt: at,
    publishedAt: '',
  });
  prune(s, e);
  note(
    s,
    kindNames[kind],
    e.id,
    created ? kindNames[kind] + ' Created' : kindNames[kind] + ' Updated',
    title + ' · version ' + e.latest + (notes ? ' · ' + notes : ''),
    created ? '' : previous,
    e.status,
  );
  return e;
}
function blocking(s: Store, e: Entry, version: Version) {
  if (!s.settings.validateBeforePublish) return;
  const v = validate(context('draft', stamp(), undefined, s), e.kind, version.snapshot, e.id);
  check(
    v.ok,
    'Fix ' +
      v.errors.length +
      ' blocking issue(s) first: ' +
      v.errors
        .slice(0, 3)
        .map((i) => i.message)
        .join('; '),
  );
}
function publishVersion(s: Store, e: Entry, number: number, how: string) {
  const v = versionOf(s, e, number);
  check(v, 'That version no longer exists.');
  blocking(s, e, v);
  const at = stamp();
  const previous = e.status;
  v.publishedAt = at;
  e.publishedVersion = number;
  e.publishedAt = at;
  e.unpublishedAt = '';
  e.status = 'Published';
  note(
    s,
    kindNames[e.kind],
    e.id,
    'Content Published',
    e.title + ' · version ' + number + ' · ' + how,
    previous,
    'Published',
  );
}
function unpublish(s: Store, e: Entry, status: 'Unpublished' | 'Archived', type: string) {
  const previous = e.status;
  e.publishedVersion = null;
  e.unpublishedAt = stamp();
  e.status = status;
  note(s, kindNames[e.kind], e.id, type, e.title, previous, status);
}
function usedBy(s: Store, id: string) {
  const needle = '"' + id + '"';
  return s.entries.filter(
    (x) =>
      x.id !== id &&
      (JSON.stringify(x.draft).includes(needle) ||
        s.versions.some((v) => v.entryId === x.id && JSON.stringify(v.snapshot).includes(needle))),
  );
}
export function mediaUsage(s: Store, id: string) {
  const needle = '"' + id + '"';
  const out: { kind: Kind | 'seo' | 'settings'; id: string; title: string; where: string }[] = [];
  for (const x of s.entries) {
    const live = x.publishedVersion !== null && JSON.stringify(snapshotOf(s, x)).includes(needle);
    const draft = JSON.stringify(x.draft).includes(needle);
    const kept = s.versions.some(
      (v) =>
        v.entryId === x.id &&
        v.number !== x.publishedVersion &&
        JSON.stringify(v.snapshot).includes(needle),
    );
    if (live || draft || kept)
      out.push({
        kind: x.kind,
        id: x.id,
        title: x.title,
        where: live ? 'Published' : draft ? 'Draft' : 'Kept version',
      });
  }
  for (const o of s.seo)
    if (o.ogImage === id)
      out.push({
        kind: 'seo',
        id: o.id,
        title: o.entityType + ' ' + o.entityId,
        where: 'Social image',
      });
  if (s.settings.defaultOgImage === id)
    out.push({
      kind: 'settings',
      id: 'settings',
      title: 'CMS settings',
      where: 'Default social image',
    });
  return out;
}
const chain = (s: Store, source: string, destination: string, ignore: string) => {
  const map = new Map(
    s.redirects.filter((r) => r.active && r.id !== ignore).map((r) => [r.source, r.destination]),
  );
  map.set(source, destination);
  const seen = new Set<string>();
  for (let x: string | undefined = source; x; x = map.get(x)) {
    if (seen.has(x)) return true;
    seen.add(x);
  }
  return false;
};

function run(s: Store, c: Command): string {
  switch (c.action) {
    case 'save':
      return saveEntry(s, c.kind, c.id, c.data, c.revision, c.notes).id;
    case 'settings': {
      s.settings = c.data;
      note(s, 'Settings', 'settings', 'Settings Updated', 'CMS settings');
      return '';
    }
    case 'simulate': {
      let n = 0;
      for (const x of s.schedules
        .filter((y) => y.status === 'Pending' && y.publishAt <= c.at && (!c.id || y.id === c.id))
        .sort((a, b) => a.publishAt.localeCompare(b.publishAt))) {
        const e = s.entries.find((y) => y.id === x.entryId);
        x.executedAt = c.at;
        if (!e || e.status === 'Archived') {
          x.status = 'Failed';
          x.error = 'The content is archived or no longer exists.';
          continue;
        }
        try {
          publishVersion(s, e, x.version, 'scheduled for ' + x.publishAt);
          x.status = 'Executed';
          n++;
        } catch (err) {
          // The previously published version stays live.
          x.status = 'Failed';
          x.error = err instanceof Error ? err.message : 'Publishing failed.';
          if (e.status === 'Scheduled')
            e.status = e.publishedVersion !== null ? 'Published' : 'Draft';
          note(s, kindNames[e.kind], e.id, 'Publishing Failed', x.error);
        }
      }
      for (const x of s.schedules.filter(
        (y) =>
          y.status === 'Executed' &&
          y.unpublishAt &&
          y.unpublishAt <= c.at &&
          (!c.id || y.id === c.id),
      )) {
        const e = s.entries.find((y) => y.id === x.entryId);
        if (e && e.publishedVersion === x.version) {
          unpublish(s, e, 'Unpublished', 'Content Unpublished');
          n++;
        }
      }
      return String(n);
    }
    case 'mediaCreate': {
      const d = c.data;
      const { allowedTypes, maxImageMb, maxVideoMb } = s.settings;
      check(allowedTypes.includes(d.mime), 'This file type is not allowed: ' + d.mime);
      const type = d.mime.startsWith('image/')
        ? 'Image'
        : d.mime.startsWith('video/')
          ? 'Video'
          : 'Document';
      check(
        type !== 'Image' || d.size <= maxImageMb * 1_048_576,
        'Images can be at most ' + maxImageMb + ' MB.',
      );
      check(
        type !== 'Video' || d.size <= maxVideoMb * 1_048_576,
        'Videos can be at most ' + maxVideoMb + ' MB.',
      );
      check(type !== 'Image' || (d.width > 0 && d.height > 0), 'The image size could not be read.');
      check(
        !d.folderId || s.folders.some((f) => f.id === d.folderId),
        'The folder no longer exists.',
      );
      const id = 'med-' + ++s.sequence;
      const at = stamp();
      s.media.unshift({
        id,
        name: d.name,
        displayName: d.name.replace(/\.[^.]+$/, ''),
        type,
        mime: d.mime,
        size: d.size,
        width: d.width,
        height: d.height,
        duration: d.duration,
        ref: d.ref,
        alt: d.alt,
        caption: '',
        description: '',
        folderId: d.folderId,
        tags: d.tags,
        uploadedBy: actor,
        uploadedAt: at,
        updatedAt: at,
      });
      note(s, 'Media', id, 'Media Uploaded', d.name);
      return id;
    }
    case 'mediaUpdate': {
      const m = s.media.find((x) => x.id === c.id);
      check(m, 'Media not found.');
      check(
        !c.data.folderId || s.folders.some((f) => f.id === c.data.folderId),
        'The folder no longer exists.',
      );
      Object.assign(m, c.data, { updatedAt: stamp() });
      note(s, 'Media', m.id, 'Media Metadata Updated', m.displayName);
      return m.id;
    }
    case 'mediaDelete': {
      const m = s.media.find((x) => x.id === c.id);
      check(m, 'Media not found.');
      const used = mediaUsage(s, c.id);
      check(
        !used.length,
        'This file is used by ' +
          used
            .slice(0, 3)
            .map((u) => u.title)
            .join(', ') +
          (used.length > 3 ? ' and ' + (used.length - 3) + ' more' : '') +
          '.',
      );
      s.media = s.media.filter((x) => x !== m);
      note(s, 'Media', m.id, 'Media Deleted', m.displayName);
      return m.ref;
    }
    case 'folderSave': {
      check(
        !s.folders.some(
          (f) =>
            f.id !== c.id &&
            f.parentId === c.parentId &&
            f.name.toLowerCase() === c.name.toLowerCase(),
        ),
        'A folder with this name exists here.',
      );
      check(
        !c.parentId || s.folders.some((f) => f.id === c.parentId),
        'The parent folder no longer exists.',
      );
      const f = s.folders.find((x) => x.id === c.id);
      check(!c.id || f, 'Folder not found.');
      check(!f || c.parentId !== f.id, 'A folder cannot be inside itself.');
      if (f) Object.assign(f, { name: c.name, parentId: c.parentId });
      else s.folders.push({ id: 'fld-' + ++s.sequence, name: c.name, parentId: c.parentId });
      return f?.id ?? '';
    }
    case 'folderDelete': {
      check(
        !s.media.some((m) => m.folderId === c.id) && !s.folders.some((f) => f.parentId === c.id),
        'Move or delete the contents of this folder first.',
      );
      s.folders = s.folders.filter((f) => f.id !== c.id);
      return c.id;
    }
    case 'seoSave': {
      const d = c.data;
      check(
        !d.canonical ||
          !s.seo.some(
            (o) =>
              (o.entityType !== d.entityType || o.entityId !== d.entityId) &&
              o.canonical === d.canonical,
          ),
        'Another record already uses this canonical address.',
      );
      check(
        !d.ogImage.startsWith('med-') || s.media.some((m) => m.id === d.ogImage),
        'The social image no longer exists.',
      );
      const old = s.seo.find((o) => o.entityType === d.entityType && o.entityId === d.entityId);
      if (old) Object.assign(old, d, { updatedAt: stamp() });
      else s.seo.push({ ...d, id: 'seo-' + ++s.sequence, updatedAt: stamp() });
      note(s, 'SEO', d.entityId, 'SEO Metadata Updated', d.entityType);
      return d.entityId;
    }
    case 'redirectSave': {
      const d = c.data;
      const old = s.redirects.find((r) => r.id === c.id);
      check(!c.id || old, 'Redirect not found.');
      check(d.source !== d.destination, 'The source and the destination are the same.');
      check(
        !reservedPaths.some((p) => d.source === '/' + p || d.source.startsWith('/' + p + '/')),
        'This source path is reserved for the application.',
      );
      check(
        !d.active || !s.redirects.some((r) => r.id !== c.id && r.active && r.source === d.source),
        'An active redirect already uses this source.',
      );
      check(
        !d.active || !chain(s, d.source, d.destination, c.id),
        'This redirect would loop back to itself.',
      );
      check(
        safeInternal(d.destination) || safeExternal(d.destination),
        'The destination is not safe.',
      );
      if (old) Object.assign(old, d, { updatedAt: stamp() });
      else
        s.redirects.push({
          ...d,
          id: 'rdr-' + ++s.sequence,
          createdAt: stamp(),
          updatedAt: stamp(),
        });
      note(s, 'Redirect', old?.id ?? d.source, 'Redirect Saved', d.source + ' → ' + d.destination);
      return old?.id ?? '';
    }
    case 'blogCategorySave': {
      const slug = c.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      check(slug, 'Enter a name.');
      check(
        !s.blogCategories.some((b) => b.id !== c.id && b.slug === slug),
        'This category exists.',
      );
      const old = s.blogCategories.find((b) => b.id === c.id);
      if (old) Object.assign(old, { name: c.name, slug, description: c.description });
      else
        s.blogCategories.push({
          id: 'blc-' + ++s.sequence,
          name: c.name,
          slug,
          description: c.description,
        });
      return old?.id ?? '';
    }
    case 'scheduleEdit': {
      const x = s.schedules.find((y) => y.id === c.id);
      check(x?.status === 'Pending', 'Only a pending schedule can be edited.');
      check(!c.unpublishAt || c.unpublishAt > c.publishAt, 'The end must be after the start.');
      Object.assign(x, {
        publishAt: c.publishAt,
        unpublishAt: c.unpublishAt,
        timeZone: c.timeZone,
      });
      note(s, kindNames[x.kind], x.entryId, 'Schedule Updated', x.title);
      return x.id;
    }
    case 'scheduleCancel': {
      const x = s.schedules.find((y) => y.id === c.id);
      check(x?.status === 'Pending', 'Only a pending schedule can be cancelled.');
      x.status = 'Cancelled';
      const e = s.entries.find((y) => y.id === x.entryId);
      if (e?.status === 'Scheduled') e.status = e.publishedVersion !== null ? 'Published' : 'Draft';
      note(s, kindNames[x.kind], x.entryId, 'Schedule Cancelled', x.title);
      return x.id;
    }
  }
  const e = find(s, c.id);
  switch (c.action) {
    case 'review': {
      check(
        ['Draft', 'Unpublished'].includes(e.status) ||
          (e.publishedVersion !== null && e.status !== 'Pending Review'),
        'Only a draft can be submitted for review.',
      );
      const v = versionOf(s, e, e.latest)!;
      const r = validate(context('draft', stamp(), undefined, s), e.kind, v.snapshot, e.id);
      check(
        r.ok,
        'Fix ' +
          r.errors.length +
          ' blocking issue(s) before review: ' +
          r.errors
            .slice(0, 2)
            .map((i) => i.message)
            .join('; '),
      );
      e.status = 'Pending Review';
      note(
        s,
        kindNames[e.kind],
        e.id,
        'Content Review Requested',
        e.title,
        'Draft',
        'Pending Review',
      );
      break;
    }
    case 'approve':
      check(e.status === 'Pending Review', 'Only content that waits for review can be approved.');
      e.status = 'Approved';
      note(s, kindNames[e.kind], e.id, 'Content Approved', e.title, 'Pending Review', 'Approved');
      break;
    case 'publish': {
      check(
        e.status !== 'Archived',
        'Archived content cannot be published. Restore a version into a new draft first.',
      );
      check(
        !(e.status === 'Published' && e.publishedVersion === e.latest),
        'The latest version is already published.',
      );
      check(
        !s.settings.requireReview || e.status === 'Approved' || e.status === 'Scheduled',
        'Submit this content for review and approve it before publishing.',
      );
      cancelSchedules(s, e, 'Published immediately');
      publishVersion(s, e, e.latest, c.notes || 'immediate');
      break;
    }
    case 'unpublish':
      check(e.publishedVersion !== null, 'This content is not published.');
      guardPage(s, e);
      cancelSchedules(s, e, 'Unpublished');
      unpublish(s, e, 'Unpublished', 'Content Unpublished');
      break;
    case 'archive':
      check(e.status !== 'Archived', 'This content is already archived.');
      check(!singleton(e.kind), 'The ' + kindNames[e.kind].toLowerCase() + ' cannot be archived.');
      guardPage(s, e);
      cancelSchedules(s, e, 'Archived');
      unpublish(s, e, 'Archived', 'Content Archived');
      break;
    case 'restore': {
      const v = versionOf(s, e, c.version);
      check(v, 'That version no longer exists.');
      saveEntry(s, e.kind, e.id, v.snapshot, null, 'Restored from version ' + c.version);
      note(
        s,
        kindNames[e.kind],
        e.id,
        'Previous Version Restored',
        e.title + ' · version ' + c.version,
      );
      break;
    }
    case 'delete': {
      check(
        e.status === 'Draft' &&
          e.publishedVersion === null &&
          !s.versions.some((v) => v.entryId === e.id && v.publishedAt),
        'Only a draft that was never published can be deleted. Archive it instead.',
      );
      check(!singleton(e.kind), 'This record cannot be deleted.');
      const users = usedBy(s, e.id);
      check(
        !users.length,
        'It is used by ' +
          users
            .slice(0, 3)
            .map((u) => u.title)
            .join(', ') +
          '.',
      );
      s.entries = s.entries.filter((x) => x !== e);
      s.versions = s.versions.filter((v) => v.entryId !== e.id);
      s.schedules = s.schedules.filter((x) => x.entryId !== e.id);
      note(s, kindNames[e.kind], e.id, 'Draft Deleted', e.title);
      return e.id;
    }
    case 'duplicate': {
      check(!singleton(e.kind), 'This record cannot be duplicated.');
      const copy = structuredClone(e.draft) as Record<string, unknown>;
      const taken = (k: string) => s.entries.some((x) => x.kind === e.kind && x.key === k);
      if (e.kind === 'banner') {
        let code = String(copy.code).slice(0, 24) + '-COPY';
        for (let n = 2; taken(code); n++) code = String(copy.code).slice(0, 22) + '-C' + n;
        copy.code = code;
        copy.name = String(copy.name).slice(0, 110) + ' (copy)';
      } else if (e.kind === 'page' || e.kind === 'article') {
        let slug = String(copy.slug).slice(0, 100) + '-copy';
        for (let n = 2; taken(slug); n++) slug = String(copy.slug).slice(0, 100) + '-copy-' + n;
        copy.slug = slug;
        copy.title = String(copy.title).slice(0, 150) + ' (copy)';
      } else copy.name = String(copy.name).slice(0, 110) + ' (copy)';
      return saveEntry(s, e.kind, '', copy, null, 'Duplicated from ' + e.id).id;
    }
    case 'schedule': {
      check(s.settings.schedules, 'Publishing schedules are disabled in settings.');
      check(e.status !== 'Archived', 'Archived content cannot be scheduled.');
      check(c.publishAt > stamp(), 'Choose a time in the future.');
      check(!c.unpublishAt || c.unpublishAt > c.publishAt, 'The end must be after the start.');
      check(
        !s.settings.requireReview || e.status === 'Approved',
        'Approve this content before scheduling it.',
      );
      check(
        !s.schedules.some((x) => x.entryId === e.id && x.status === 'Pending'),
        'A schedule already exists. Edit or cancel it first.',
      );
      blocking(s, e, versionOf(s, e, e.latest)!);
      const x: Schedule = {
        id: uid(s, 'SCH'),
        entryId: e.id,
        kind: e.kind,
        title: e.title,
        version: e.latest,
        publishAt: c.publishAt,
        unpublishAt: c.unpublishAt,
        timeZone: c.timeZone,
        status: 'Pending',
        error: '',
        createdBy: actor,
        createdAt: stamp(),
        executedAt: '',
      };
      s.schedules.unshift(x);
      if (e.publishedVersion === null) e.status = 'Scheduled';
      note(
        s,
        kindNames[e.kind],
        e.id,
        'Content Scheduled',
        e.title + ' · ' + c.publishAt,
        '',
        'Scheduled',
      );
      return x.id;
    }
  }
  return e.id;
}
export function executeCms(command: unknown) {
  const s = storedCms();
  const c = commandSchema.parse(command);
  const id = run(s, c);
  saveCms(s);
  return { id };
}
export const entryKinds = kinds;
