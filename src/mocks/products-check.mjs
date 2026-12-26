import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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
  const { allProducts, readProductState } = await load('mocks/data/products.ts');
  const { resolveProductImage } = await load('modules/admin/products/utils/product-media.ts');
  const { getInventorySnapshot } = await load(
    'modules/admin/inventory/shared/services/repository.ts',
  );
  const { catalog } = await load('mocks/data/order-catalog.ts');

  const t = Date.now();
  const list = allProducts();
  const demo = list.filter((p) => p.id.startsWith('product-demo-'));
  assert.equal(demo.length, 500, 'five hundred demo products');
  assert.equal(new Set(list.map((p) => p.id)).size, list.length, 'unique ids');
  assert.equal(new Set(list.map((p) => p.code)).size, list.length, 'unique codes');
  assert.equal(new Set(demo.map((p) => p.name)).size, 500, 'unique names');
  assert(demo.every((p) => p.categoryName !== 'Unknown category' && p.brandName !== 'Unbranded'));
  assert(demo.every((p) => p.media.length === 3 && p.skus.length === 1));
  const photos = new Set();
  for (const p of list) {
    assert.equal(new Set(p.media.map((m) => m.src)).size, 3, p.name);
    for (const m of p.media) {
      const url = await resolveProductImage(m.src);
      assert.match(url, /^\/product-photos\/[a-z]+-\d{2}\.webp$/, p.name);
      if (photos.has(url)) continue;
      const data = readFileSync('public' + url);
      assert.equal(data.toString('ascii', 8, 12), 'WEBP', url);
      assert.equal(data.readUInt32LE(4) + 8, data.length, url);
      photos.add(url);
    }
  }
  const files = readdirSync('public/product-photos').filter((file) => file.endsWith('.webp'));
  assert.equal(photos.size, files.length, 'all photos used');
  assert.match(list.find((p) => p.name.includes('Peanut Butter')).media[0].src, /\/peanut-/);
  assert.match(await resolveProductImage('generated:sneaker:210:0'), /\/sneaker-/);
  // A second read adds nothing, and deleting products stays final.
  const again = allProducts().length;
  assert.equal(again, list.length);
  const state = readProductState();
  assert.equal(state.demoCatalog, true);
  // An existing browser may have both generated and user-provided media, in a custom order.
  const seed = state.products.find((p) => p.id === 'product-studio-headphones');
  seed.media.reverse();
  seed.media[0].src = 'generated:headphones:225:2';
  seed.media[0].alt = seed.name + ' · Studio · lifestyle view';
  seed.media[1].src = 'product-media:uploaded';
  seed.media[2].src = 'generated:headphones:225:0';
  seed.media[2].alt = 'Custom caption';
  localStorage.setItem('commerce-admin-products-v1', JSON.stringify(state));
  const upgraded = readProductState().products.find((p) => p.id === seed.id);
  assert.deepEqual(
    upgraded.media.map((m) => m.id),
    seed.media.map((m) => m.id),
  );
  assert.equal(upgraded.media[0].src, '/product-photos/headphones-03.webp');
  assert.equal(upgraded.media[0].alt, seed.name + ' · Photo 3');
  assert.deepEqual(upgraded.media[1], seed.media[1]);
  assert.equal(upgraded.media[2].alt, 'Custom caption');
  assert(!localStorage.getItem('commerce-admin-products-v1').includes('generated:'));
  // Inventory follows the catalog, and published ones can be ordered.
  const records = getInventorySnapshot().records;
  assert(
    demo.every((p) => records.some((r) => r.skuId === p.skus[0].id)),
    'inventory has demo skus',
  );
  assert(
    catalog().filter((c) => c.productId.startsWith('product-demo-')).length > 200,
    'orderable',
  );
  const bytes = localStorage.getItem('commerce-admin-products-v1').length;
  assert(bytes < 1_600_000, 'product storage ' + bytes);
  console.log(
    'Products checks passed.',
    list.length,
    'products,',
    Math.round(bytes / 1024),
    'KB,',
    Date.now() - t,
    'ms',
  );
} finally {
  await vite.close();
}
