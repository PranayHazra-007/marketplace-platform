import { homepageSchema, type Device, type Kind } from '@/modules/admin/cms/shared/types/domain';
import { check } from '@/modules/admin/orders/shared/domain';
import {
  articleOf,
  bannerOf,
  categoryCollectionOf,
  context,
  footerOf,
  homepageOf,
  menuOf,
  pageOf,
  productCollectionOf,
  promoOf,
  sliderOf,
  validate,
  type Mode,
} from './cms-resolve';
import { readCms } from './cms-store';

/** Administrator previews. They resolve draft or published content at any chosen date. */
export function previewHomepage(mode: Mode, at: string, device?: Device) {
  return homepageOf(context(mode, at, device), true);
}
/** Resolves sections that are not saved yet, in a copy of the store that is never written. */
export function previewSections(sections: unknown, at: string, device?: Device) {
  const store = readCms();
  const parsed = homepageSchema.parse({ sections });
  const copy = {
    ...store,
    entries: store.entries.map((e) => (e.id === 'homepage' ? { ...e, draft: parsed as never } : e)),
  };
  return homepageOf(context('draft', at, device, copy), true);
}
export function previewShell(mode: Mode, at: string, device?: Device) {
  const ctx = context(mode, at, device);
  const menus = ctx.s.entries
    .filter((e) => e.kind === 'menu')
    .flatMap((e) => menuOf(ctx, e.id) ?? []);
  const announcements = ctx.s.entries
    .filter((e) => e.kind === 'banner')
    .flatMap((e) =>
      ctx.content('banner', e.id)?.placement === 'Header Announcement Bar'
        ? (bannerOf(ctx, e.id) ?? [])
        : [],
    );
  return { mode, at, menus, footer: footerOf(ctx), announcements };
}
export function previewEntry(
  id: string,
  mode: Mode,
  at: string,
  device?: Device,
  version?: number,
) {
  const store = readCms();
  // An earlier version is shown by putting its snapshot in place of the draft, in a copy that is never saved.
  const old = version
    ? store.versions.find((v) => v.entryId === id && v.number === version)
    : undefined;
  check(!version || old, 'That version no longer exists.');
  const copy = old
    ? {
        ...store,
        entries: store.entries.map((e) =>
          e.id === id ? { ...e, draft: old.snapshot as never } : e,
        ),
      }
    : store;
  const ctx = context(old ? 'draft' : mode, at, device, copy);
  const e = ctx.entries.get(id);
  check(e, 'Content not found.');
  const k: Kind = e.kind;
  const resolved =
    k === 'banner'
      ? bannerOf(ctx, id)
      : k === 'slider'
        ? sliderOf(ctx, id)
        : k === 'category-collection'
          ? categoryCollectionOf(ctx, id)
          : k === 'product-collection'
            ? productCollectionOf(ctx, id)
            : k === 'promo-section'
              ? promoOf(ctx, id)
              : k === 'menu'
                ? menuOf(ctx, id)
                : k === 'footer'
                  ? footerOf(ctx)
                  : k === 'page'
                    ? pageOf(ctx, id)
                    : k === 'article'
                      ? articleOf(ctx, id)
                      : homepageOf(ctx, true);
  return {
    kind: k,
    mode,
    at,
    id,
    title: e.title,
    resolved,
    hidden:
      resolved === null
        ? mode === 'published'
          ? 'There is no published version that is visible at this date.'
          : 'This content is outside its dates at the chosen time.'
        : '',
  };
}
export function validateDraft(input: { kind: Kind; id?: string; data: unknown }) {
  return validate(
    context('draft', new Date().toISOString()),
    input.kind,
    input.data,
    input.id ?? '',
  );
}
/** What a visitor would reach after the mock redirect rules. Real redirects need a server. */
export function resolveRedirect(path: string) {
  const rules = new Map(
    readCms()
      .redirects.filter((r) => r.active)
      .map((r) => [r.source, r]),
  );
  const chain = [path];
  let loop = false;
  for (let x = rules.get(path); x; x = rules.get(chain.at(-1)!)) {
    if (chain.includes(x.destination)) {
      loop = true;
      break;
    }
    chain.push(x.destination);
    if (chain.length > 10) break;
  }
  return {
    chain,
    final: chain.at(-1)!,
    hops: chain.length - 1,
    loop,
    note: 'Simulated in the browser. A real 301 or 302 needs the hosting layer.',
  };
}
