import { createServer } from 'vite';
import { setupServer } from 'msw/node';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (name) => vite.ssrLoadModule('/src/' + name);
  const { readCms, storedCms, cmsKey } = await load('mocks/data/cms-store.ts');
  const { executeCms } = await load('mocks/data/cms-actions.ts');
  const q = await load('mocks/data/cms-query.ts');
  const { context, homepageOf, validate, productsOf, promoOf } = await load(
    'mocks/data/cms-resolve.ts',
  );
  const { storefront } = await load('mocks/data/cms-storefront.ts');
  const { previewHomepage, resolveRedirect, validateDraft } = await load(
    'mocks/data/cms-preview.ts',
  );
  const { cmsHandlers } = await load('mocks/handlers/cms.ts');
  const svc = await load('modules/admin/cms/shared/services/cms-service.ts');
  const { sanitizeRich, readingMinutes } = await load('modules/admin/cms/shared/utils/rich.ts');
  const { storefrontHref } = await load('modules/admin/cms/shared/utils/destination.ts');
  const { encodeCsv } = await load('modules/admin/customers/shared/csv.ts');
  const { lists, kinds } = await load('modules/admin/cms/shared/types/domain.ts');
  const { storedPromotions } = await load('mocks/data/promotion-store.ts');
  const server = setupServer(...cmsHandlers);
  server.listen({ onUnhandledRequest: 'error' });
  const run = (c) => executeCms(c).id;
  const entry = (id) => storedCms().entries.find((e) => e.id === id);
  const refuse = (c, pattern) => {
    const before = JSON.stringify([...storage]);
    assert.throws(() => executeCms(c), pattern);
    assert.equal(JSON.stringify([...storage]), before, 'a refused command must not write');
  };
  const nowIso = () => new Date().toISOString();

  // Seeds
  const s = readCms();
  assert.ok(s.seeded);
  assert.equal(readCms().revision, s.revision, 'reading again does not seed again');
  const byKind = (k) => s.entries.filter((e) => e.kind === k);
  assert.ok(
    byKind('banner').length >= 8 && byKind('page').length === 10 && byKind('article').length === 5,
  );
  assert.equal(byKind('homepage').length, 1);
  assert.equal(byKind('footer').length, 1);
  const states = new Set(s.entries.map((e) => e.status));
  for (const st of ['Draft', 'Pending Review', 'Approved', 'Scheduled', 'Published'])
    assert.ok(states.has(st), st + ' exists');
  const home = entry('homepage');
  assert.ok(
    home.publishedVersion < home.latest,
    'the draft homepage is ahead of the published one',
  );
  assert.ok(
    s.versions.filter((v) => v.entryId === 'homepage').length >= 3,
    'previous versions exist',
  );
  assert.ok(
    s.media.length >= 10 && s.seo.length >= 5 && s.redirects.length >= 3 && s.activity.length > 40,
  );
  for (const m of s.media) assert.ok(m.alt, 'seed media has alt text');

  // Draft and published stay separate
  const live = homepageOf(context('published', nowIso()));
  const draft = homepageOf(context('draft', nowIso()));
  assert.ok(draft.sections.length > live.sections.length);
  assert.ok(!live.sections.some((x) => x.id === 'brands' || x.id === 'blog'));
  const pub = storefront('homepage', '', {});
  assert.equal(JSON.stringify(pub).includes('"draft"'), false);
  for (const sec of live.sections) assert.ok(sec.data !== undefined);
  const hero = live.sections.find((x) => x.type === 'hero-slider');
  assert.equal(hero.data.slider.slides.length, 3);
  assert.ok(hero.data.slider.slides[0].cta.href.startsWith('/category/'));
  assert.ok(hero.data.slider.slides[0].heading.includes('30%'), 'published banner v2 is live');

  // A draft edit does not reach the storefront until it is published
  const audio = byKind('banner').find((e) => e.key === 'HERO-AUDIO');
  const before = audio.draft;
  run({
    action: 'save',
    kind: 'banner',
    id: audio.id,
    data: { ...before, heading: 'DRAFT-ONLY-HEADING' },
    revision: entry(audio.id).revision,
    notes: '',
  });
  assert.ok(!JSON.stringify(storefront('homepage', '', {})).includes('DRAFT-ONLY-HEADING'));
  assert.ok(JSON.stringify(previewHomepage('draft', nowIso())).includes('DRAFT-ONLY-HEADING'));
  assert.ok(!JSON.stringify(previewHomepage('published', nowIso())).includes('DRAFT-ONLY-HEADING'));
  refuse(
    { action: 'save', kind: 'banner', id: audio.id, data: before, revision: 0, notes: '' },
    /changed elsewhere/,
  );
  run({ action: 'publish', id: audio.id, notes: '' });
  assert.ok(JSON.stringify(storefront('homepage', '', {})).includes('DRAFT-ONLY-HEADING'));
  refuse({ action: 'publish', id: audio.id, notes: '' }, /already published/);
  const versionsBefore = storedCms().versions.filter((v) => v.entryId === audio.id).length;
  // Restoring makes a new draft and keeps every later version
  run({ action: 'restore', id: audio.id, version: 1 });
  assert.equal(
    storedCms().versions.filter((v) => v.entryId === audio.id).length,
    versionsBefore + 1,
  );
  assert.equal(
    entry(audio.id).publishedVersion,
    versionsBefore,
    'the published version did not move',
  );
  assert.ok(
    JSON.stringify(storefront('homepage', '', {})).includes('DRAFT-ONLY-HEADING'),
    'the live content is unchanged by a restore',
  );

  // Validation and failed publishing keep the previous version
  const bad = { ...entry(audio.id).draft, cta: { type: 'Product', ref: 'product-does-not-exist' } };
  assert.ok(!validateDraft({ kind: 'banner', id: audio.id, data: bad }).ok);
  run({
    action: 'save',
    kind: 'banner',
    id: audio.id,
    data: bad,
    revision: null,
    notes: 'broken link',
  });
  const publishedBefore = entry(audio.id).publishedVersion;
  refuse({ action: 'publish', id: audio.id, notes: '' }, /blocking issue/);
  assert.equal(entry(audio.id).publishedVersion, publishedBefore);
  run({
    action: 'save',
    kind: 'banner',
    id: audio.id,
    data: { ...bad, cta: { type: 'None', ref: '' }, ctaLabel: '' },
    revision: null,
    notes: '',
  });
  assert.ok(
    validateDraft({
      kind: 'banner',
      id: audio.id,
      data: { ...before, cta: { type: 'None', ref: '' }, ctaLabel: '' },
    }).ok,
  );
  refuse(
    {
      action: 'save',
      kind: 'banner',
      id: '',
      data: { ...before, code: 'HERO-FASHION' },
      revision: null,
      notes: '',
    },
    /already in use/,
  );
  refuse(
    {
      action: 'save',
      kind: 'banner',
      id: '',
      data: {
        ...before,
        code: 'X1',
        cta: { type: 'External URL', ref: 'javascript:alert(1)' },
        ctaLabel: 'Go',
      },
      revision: null,
      notes: '',
    },
    /https/,
  );
  refuse(
    {
      action: 'save',
      kind: 'banner',
      id: '',
      data: { ...before, code: 'X2', desktopImage: 'file:///c:/secret.png' },
      revision: null,
      notes: '',
    },
    /media library/,
  );

  // Rich text
  assert.equal(
    sanitizeRich(
      '<p onclick="x()">Hi <a href="javascript:alert(1)">bad</a> <a href="/ok">ok</a><script>alert(1)</script></p>',
    ),
    '<p>Hi <a>bad</a> <a href="/ok" rel="noopener noreferrer">ok</a></p>',
  );
  const page = (over) => ({
    title: 'Check page',
    slug: 'check-page',
    type: 'General',
    shortDescription: '',
    blocks: [{ id: 'b1', type: 'paragraph', text: 'x' }],
    featuredImage: '',
    template: 'Standard',
    demoContent: true,
    ...over,
  });
  refuse(
    {
      action: 'save',
      kind: 'page',
      id: '',
      data: page({ blocks: [{ id: 'r', type: 'rich', html: '<img src=x onerror=alert(1)>' }] }),
      revision: null,
      notes: '',
    },
    /not allowed|script/i,
  );
  refuse(
    {
      action: 'save',
      kind: 'page',
      id: '',
      data: page({ slug: 'about-us' }),
      revision: null,
      notes: '',
    },
    /already used/,
  );
  refuse(
    {
      action: 'save',
      kind: 'page',
      id: '',
      data: page({ slug: 'admin' }),
      revision: null,
      notes: '',
    },
    /reserved/,
  );
  refuse(
    {
      action: 'save',
      kind: 'page',
      id: '',
      data: page({ slug: 'Bad Slug' }),
      revision: null,
      notes: '',
    },
    /lowercase/,
  );
  const pid = run({
    action: 'save',
    kind: 'page',
    id: '',
    data:
      page({
        blocks: [{ id: 'r', type: 'rich', html: '<p>ok <b>bold</b></p><iframe src="x"></iframe>' }],
      }).constructor === Object
        ? page({
            blocks: [{ id: 'r', type: 'rich', html: '<p>ok <b>bold</b> <a href="/x">l</a></p>' }],
          })
        : null,
    revision: null,
    notes: '',
  });
  assert.ok(entry(pid).draft.blocks[0].html.includes('<b>bold</b>'));
  assert.equal(readingMinutes([{ id: 'p', type: 'paragraph', text: 'word '.repeat(450) }]), 3);

  // Menus
  const menu = byKind('menu').find((e) => e.title === 'Primary header');
  const items = menu.draft.items;
  const cyc = items.map((i) => (i.id === 'item-2' ? { ...i, parentId: 'item-3' } : i));
  refuse(
    {
      action: 'save',
      kind: 'menu',
      id: menu.id,
      data: { ...menu.draft, items: cyc },
      revision: null,
      notes: '',
    },
    /own ancestor/,
  );
  const deep = [
    ...items,
    { ...items[0], id: 'd1', parentId: 'item-3', label: 'L3' },
    { ...items[0], id: 'd2', parentId: 'd1', label: 'L4' },
  ];
  run({
    action: 'save',
    kind: 'menu',
    id: menu.id,
    data: { ...menu.draft, items: deep },
    revision: null,
    notes: '',
  });
  refuse({ action: 'publish', id: menu.id, notes: '' }, /deeper than the allowed/);
  run({
    action: 'save',
    kind: 'menu',
    id: menu.id,
    data: menu.draft,
    revision: null,
    notes: 'back',
  });

  // Pages used by live navigation cannot be removed
  const about = byKind('page').find((e) => e.key === 'about-us');
  refuse({ action: 'archive', id: about.id }, /used by published/);
  refuse({ action: 'unpublish', id: about.id }, /used by published/);

  // Media
  const mediaUsed = s.media.find((m) => m.displayName === 'headphones-02');
  refuse({ action: 'mediaDelete', id: mediaUsed.id }, /used by/);
  const newMedia = run({
    action: 'mediaCreate',
    data: {
      name: 'temp.png',
      mime: 'image/png',
      size: 1000,
      width: 100,
      height: 80,
      duration: 0,
      ref: 'product-media:abc',
      alt: 'Temp',
      folderId: '',
      tags: [],
    },
  });
  refuse(
    {
      action: 'mediaCreate',
      data: {
        name: 'x.exe',
        mime: 'application/x-msdownload',
        size: 10,
        width: 0,
        height: 0,
        duration: 0,
        ref: 'x',
        alt: '',
        folderId: '',
        tags: [],
      },
    },
    /not allowed/,
  );
  refuse(
    {
      action: 'mediaCreate',
      data: {
        name: 'big.png',
        mime: 'image/png',
        size: 9_000_000,
        width: 10,
        height: 10,
        duration: 0,
        ref: 'product-media:big',
        alt: '',
        folderId: '',
        tags: [],
      },
    },
    /at most/,
  );
  assert.equal(run({ action: 'mediaDelete', id: newMedia }), 'product-media:abc');
  const usage = q.mediaDetail(mediaUsed.id).usage;
  assert.ok(usage.some((u) => u.kind === 'banner') && usage.some((u) => u.kind === 'seo'));
  assert.ok(
    q.mediaQuery({}).rows.some((r) => r.context.source === 'Catalog'),
    'catalogue images are listed, not copied',
  );
  assert.equal(
    storedCms().media.filter((m) => m.ref.startsWith('/product-photos/headphones-01')).length,
    0,
  );

  // Scheduling
  const spring = byKind('banner').find((e) => e.key === 'SPRING-NEW');
  const sched = storedCms().schedules.find((x) => x.entryId === spring.id);
  assert.equal(sched.status, 'Pending');
  assert.equal(entry(spring.id).status, 'Scheduled');
  refuse(
    {
      action: 'schedule',
      id: spring.id,
      publishAt: new Date(Date.now() + 864e5).toISOString(),
      unpublishAt: '',
      timeZone: 'Asia/Kolkata',
    },
    /already exists/,
  );
  refuse(
    {
      action: 'schedule',
      id: entry(audio.id).id,
      publishAt: new Date(Date.now() - 864e5).toISOString(),
      unpublishAt: '',
      timeZone: 'Asia/Kolkata',
    },
    /future/,
  );
  assert.equal(executeCms({ action: 'simulate', at: nowIso() }).id, '0', 'nothing is due yet');
  assert.equal(entry(spring.id).publishedVersion, null);
  const when = new Date(Date.now() + 4 * 864e5).toISOString();
  run({ action: 'simulate', at: when, id: sched.id });
  assert.equal(entry(spring.id).status, 'Published');
  assert.equal(storedCms().schedules.find((x) => x.id === sched.id).status, 'Executed');
  assert.equal(
    context('published', nowIso()).content('banner', spring.id),
    null,
    'a banner outside its dates is not shown',
  );
  assert.ok(
    context('published', when).content('banner', spring.id),
    'but it shows once its dates begin',
  );
  // A failed release leaves the live version alone
  const faq = byKind('page').find((e) => e.key === 'contact-us');
  const fs = storedCms().schedules.find((x) => x.entryId === faq.id);
  const live0 = entry(faq.id).publishedVersion;
  const st = storedCms();
  st.entries.find((e) => e.id === faq.id).draft.blocks = [];
  st.versions.find((v) => v.entryId === faq.id && v.number === fs.version).snapshot = {
    ...faq.draft,
    blocks: [],
  };
  localStorage.setItem(cmsKey, JSON.stringify(st));
  run({ action: 'simulate', at: new Date(Date.now() + 2 * 864e5).toISOString(), id: fs.id });
  assert.equal(storedCms().schedules.find((x) => x.id === fs.id).status, 'Failed');
  assert.equal(entry(faq.id).publishedVersion, live0);
  assert.ok(q.schedulesQuery({}).rows.length >= 3);
  refuse({ action: 'scheduleCancel', id: fs.id }, /pending/);

  // SEO and redirects
  refuse(
    {
      action: 'redirectSave',
      id: '',
      data: { source: '/a', destination: '/a', type: 'Permanent (301)', active: true },
    },
    /same/,
  );
  refuse(
    {
      action: 'redirectSave',
      id: '',
      data: { source: '/old-about', destination: '/x', type: 'Permanent (301)', active: true },
    },
    /already uses/,
  );
  run({
    action: 'redirectSave',
    id: '',
    data: { source: '/a1', destination: '/a2', type: 'Permanent (301)', active: true },
  });
  refuse(
    {
      action: 'redirectSave',
      id: '',
      data: { source: '/a2', destination: '/a1', type: 'Permanent (301)', active: true },
    },
    /loop/,
  );
  refuse(
    {
      action: 'redirectSave',
      id: '',
      data: { source: '/admin/x', destination: '/y', type: 'Permanent (301)', active: true },
    },
    /reserved/,
  );
  refuse(
    {
      action: 'redirectSave',
      id: '',
      data: {
        source: '/z',
        destination: 'javascript:alert(1)',
        type: 'Permanent (301)',
        active: true,
      },
    },
    /safe|relative/,
  );
  assert.deepEqual(resolveRedirect('/deals').chain, ['/deals', '/sale', '/campaigns/festive']);
  run({
    action: 'seoSave',
    data: {
      entityType: 'CMS Page',
      entityId: about.id,
      title: 'About',
      description: 'About us',
      canonical: '/pages/about-us',
      index: true,
      follow: true,
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      structured: 'None',
    },
  });
  refuse(
    {
      action: 'seoSave',
      data: {
        entityType: 'CMS Page',
        entityId: byKind('page').find((e) => e.key === 'faq').id,
        title: 'F',
        description: 'D',
        canonical: '/pages/about-us',
        index: true,
        follow: true,
        ogTitle: '',
        ogDescription: '',
        ogImage: '',
        structured: 'None',
      },
    },
    /canonical/,
  );
  const seo = q.seoQuery({ export: '1' });
  assert.ok(
    seo.rows.some((r) => String(r.values.Detail).includes('Duplicate meta title')),
    'duplicate titles are found',
  );
  assert.ok(seo.rows.some((r) => String(r.values.Detail).includes('Missing meta description')));
  assert.ok(q.seoQuery({ view: 'Sitemap' }).rows.length > 5);

  // Promotions and catalogue
  const ctx = context('published', nowIso());
  const trending = storedCms().entries.find((e) => e.title === 'Trending now');
  const rows = productsOf(ctx, trending.draft);
  assert.ok(rows.length > 0 && rows.every((r) => r.price > 0));
  const flash = productsOf(
    ctx,
    storedCms().entries.find((e) => e.title === 'Flash sale picks').draft,
  );
  assert.ok(
    flash.some((r) => r.promoPrice !== null && r.promoPrice < r.price),
    'a flash sale product shows the promotion engine price',
  );
  const flashSection = byKind('promo-section').find((e) => e.title === 'Flash sale');
  const p = promoOf(ctx, flashSection.id);
  assert.ok(p.available && p.countdownTo, 'the countdown uses the real promotion end');
  assert.equal(p.countdownTo, storedPromotions().promotions.find((x) => x.name === 'FLASH30').to);
  const ids = run({
    action: 'save',
    kind: 'promo-section',
    id: '',
    data: {
      ...flashSection.draft,
      name: 'Paused offer',
      promotionIds: [storedPromotions().promotions.find((x) => x.code === 'PREPAID5').id],
      policy: 'Hide when unavailable',
    },
    revision: null,
    notes: '',
  });
  run({ action: 'publish', id: ids, notes: '' });
  assert.equal(promoOf(context('published', nowIso()), ids), null, 'a paused offer is hidden');
  run({
    action: 'save',
    kind: 'promo-section',
    id: ids,
    data: { ...entry(ids).draft, policy: 'Show as unavailable' },
    revision: null,
    notes: '',
  });
  run({ action: 'publish', id: ids, notes: '' });
  assert.equal(promoOf(context('published', nowIso()), ids).available, false);
  assert.equal(storefrontHref('Product', 'a-b'), '/products/a-b');

  // Workflow rules
  const cancel = byKind('page').find((e) => e.key === 'cancellation-policy');
  assert.equal(cancel.status, 'Approved');
  refuse({ action: 'delete', id: about.id }, /never published/);
  const dup = run({ action: 'duplicate', id: about.id });
  assert.equal(entry(dup).status, 'Draft');
  assert.notEqual(entry(dup).key, 'about-us');
  run({ action: 'delete', id: dup });
  refuse({ action: 'duplicate', id: 'homepage' }, /cannot be duplicated/);
  refuse({ action: 'archive', id: 'homepage' }, /cannot be archived/);
  const arch = run({
    action: 'save',
    kind: 'page',
    id: '',
    data: page({ slug: 'to-archive' }),
    revision: null,
    notes: '',
  });
  run({ action: 'archive', id: arch });
  refuse(
    {
      action: 'save',
      kind: 'page',
      id: arch,
      data: page({ slug: 'to-archive', title: 'Changed' }),
      revision: null,
      notes: '',
    },
    /read-only/,
  );
  refuse({ action: 'publish', id: arch, notes: '' }, /Archived/);
  // Review rule
  const set = s.settings;
  run({ action: 'settings', data: { ...set, requireReview: true } });
  const rp = run({
    action: 'save',
    kind: 'page',
    id: '',
    data: page({ slug: 'review-me' }),
    revision: null,
    notes: '',
  });
  refuse({ action: 'publish', id: rp, notes: '' }, /review/);
  run({ action: 'review', id: rp });
  run({ action: 'approve', id: rp });
  run({ action: 'publish', id: rp, notes: '' });
  run({ action: 'settings', data: set });

  // Public contracts return only published content
  assert.equal(storefront('pages', 'about-us', {}).slug, 'about-us');
  assert.throws(() => storefront('pages', 'cancellation-policy', {}), /not found/i);
  assert.throws(() => storefront('pages', 'seller-guidelines', {}), /not found/i);
  assert.ok(storefront('articles', '', {}).articles.length === 3);
  assert.throws(() => storefront('articles', 'yoga-mats-compared', {}), /not found/i);
  assert.ok(storefront('navigation', '', {}).menus.length >= 4);
  assert.ok(storefront('footer', '', {}).columns.length === 3);
  assert.ok(storefront('seo', '', {}).items.every((i) => i.title && i.robots));
  assert.ok(
    !JSON.stringify(storefront('pages', 'about-us', {})).match(/revision|createdBy|note|schedule/),
  );
  assert.throws(
    () => storefront('collections', byKind('product-collection')[0].id.replace(/\d+$/, '0'), {}),
    /not found/i,
  );

  // Overview and lists
  const ov = q.overview({ from: '2026-12-01', to: '2026-12-26' });
  assert.equal(Object.keys(ov.summary).length, 12);
  assert.equal(Object.keys(ov.panels).length, 9);
  assert.equal(Object.keys(ov.charts).length, 4);
  for (const kind of [
    'banner',
    'slider',
    'category-collection',
    'product-collection',
    'promo-section',
    'menu',
    'page',
    'article',
  ]) {
    const r = q.entriesQuery(kind, {});
    assert.ok(r.total >= 1, kind);
  }
  assert.ok(
    q
      .entriesQuery('banner', { status: 'Published' })
      .rows.every((r) => r.values.Status === 'Published'),
  );
  assert.ok(q.entriesQuery('page', { search: 'privacy' }).total === 1);
  assert.ok(q.entriesQuery('banner', { sort: 'Order', dir: 'asc', export: '1' }).rows.length >= 8);
  assert.ok(q.activityQuery({}).total > 40 && q.issuesQuery({}).total >= 0);
  assert.ok(encodeCsv(q.entriesQuery('page', { export: '1' }).rows).length > 100);
  assert.equal(kinds.length, 10);

  // HTTP round trip
  const list = await svc.loadCms('banners', { search: 'HERO' });
  assert.ok(list.rows.length >= 3);
  const saved = await svc.send({
    action: 'save',
    kind: 'page',
    id: '',
    data: page({ slug: 'http-page', title: 'Http page' }),
    revision: null,
    notes: '',
  });
  assert.ok(saved.id);
  await assert.rejects(
    svc.send({
      action: 'save',
      kind: 'page',
      id: '',
      data: page({ slug: 'http-page' }),
      revision: null,
      notes: '',
    }),
    /already used/,
  );
  await svc.send({ action: 'publish', id: saved.id, notes: '' });
  assert.equal(
    (await (await fetch('http://localhost/api/storefront/pages/http-page')).json()).title,
    'Http page',
  );
  assert.equal((await fetch('http://localhost/api/storefront/pages/nope')).status, 404);
  assert.equal((await fetch('http://localhost/api/admin/cms/pages/' + saved.id)).status, 200);
  assert.equal((await fetch('http://localhost/api/admin/cms/pages/PGE-0')).status, 404);
  const detail = await (await fetch('http://localhost/api/admin/cms/homepage')).json();
  assert.ok(detail.versions.length >= 3 && detail.entry.id === 'homepage');
  assert.ok((await svc.validateContent({ kind: 'banner', data: {} })).errors.length > 0);
  await svc.send({
    action: 'save',
    kind: 'homepage',
    id: 'homepage',
    data: detail.entry.draft,
    revision: detail.entry.revision,
    notes: 'no change',
  });
  assert.equal(Object.keys(lists).length > 10, true);
  server.close();
  console.log('CMS checks passed');
} finally {
  await vite.close();
}
