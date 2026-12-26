import {
  artPrefix,
  productPhoto,
  resolveArt,
  type ArtKind,
} from '@/modules/admin/products/utils/product-art';
import type { ProductRecord, Sku, StockRecord } from '@/modules/admin/products/types';

/** Extra demo catalog: 19 product types x 26 items = 494, plus six more = 500 products. */
type Kind = {
  art: ArtKind;
  category: string;
  code: string;
  brands: string[];
  sellers: (string | null)[];
  nouns: string[];
  price: [number, number];
  grams: number;
};
const kinds: Kind[] = [
  {
    art: 'headphones',
    category: 'cat-electronics--audio',
    code: 'AUD',
    brands: ['acoustic-vale', 'lumen-drift'],
    sellers: ['seller-techorbit', null],
    nouns: ['Wireless Headphones', 'Over-Ear Headphones', 'Studio Headphones', 'Sport Earphones'],
    price: [1499, 14999],
    grams: 320,
  },
  {
    art: 'speaker',
    category: 'cat-electronics--audio',
    code: 'SPK',
    brands: ['acoustic-vale'],
    sellers: ['seller-techorbit'],
    nouns: ['Bluetooth Speaker', 'Portable Speaker', 'Party Speaker', 'Soundbar Mini'],
    price: [1299, 9999],
    grams: 700,
  },
  {
    art: 'watch',
    category: 'cat-electronics--wearables',
    code: 'WCH',
    brands: ['lumen-drift'],
    sellers: ['seller-techorbit', null],
    nouns: ['Smart Watch', 'Fitness Band Watch', 'Classic Watch', 'Sport Watch'],
    price: [1999, 24999],
    grams: 90,
  },
  {
    art: 'phone',
    category: 'cat-electronics--mobiles--smartphones',
    code: 'PHN',
    brands: ['lumen-drift', 'acoustic-vale'],
    sellers: ['seller-techorbit'],
    nouns: ['Smartphone 5G', 'Smartphone Lite', 'Smartphone Pro', 'Smartphone Max'],
    price: [8999, 79999],
    grams: 190,
  },
  {
    art: 'laptop',
    category: 'cat-electronics--computers--laptops',
    code: 'LTP',
    brands: ['lumen-drift'],
    sellers: ['seller-techorbit'],
    nouns: ['Ultrabook 14', 'Notebook 15', 'Creator Laptop', 'Student Laptop'],
    price: [29999, 119999],
    grams: 1500,
  },
  {
    art: 'tv',
    category: 'cat-electronics--televisions',
    code: 'TVS',
    brands: ['lumen-drift', 'acoustic-vale'],
    sellers: ['seller-techorbit', null],
    nouns: ['Smart TV 43', 'Smart TV 50', 'Smart TV 55', 'QLED TV 65'],
    price: [17999, 89999],
    grams: 9500,
  },
  {
    art: 'sneaker',
    category: 'cat-fashion--men--footwear',
    code: 'SNK',
    brands: ['thread-tandem', 'field-stitch'],
    sellers: ['seller-urban-thread'],
    nouns: ['Everyday Sneakers', 'Trail Runner Shoes', 'Court Sneakers', 'Canvas Slip-ons'],
    price: [1299, 7999],
    grams: 640,
  },
  {
    art: 'tee',
    category: 'cat-fashion--men--clothing',
    code: 'TEE',
    brands: ['thread-tandem', 'field-stitch', 'summit-weft'],
    sellers: ['seller-urban-thread'],
    nouns: ['Cotton T-Shirt', 'Graphic Tee', 'Polo Shirt', 'Henley Shirt'],
    price: [399, 2499],
    grams: 240,
  },
  {
    art: 'tote',
    category: 'cat-fashion--accessories',
    code: 'TOT',
    brands: ['thread-tandem', 'field-stitch'],
    sellers: ['seller-urban-thread'],
    nouns: ['Market Tote', 'Shoulder Bag', 'Weekender Tote', 'Sling Bag'],
    price: [599, 3999],
    grams: 420,
  },
  {
    art: 'backpack',
    category: 'cat-fashion--accessories',
    code: 'BKP',
    brands: ['summit-weft', 'thread-tandem'],
    sellers: ['seller-urban-thread', 'seller-motion-studio'],
    nouns: ['Daypack', 'Laptop Backpack', 'Travel Backpack', 'Hiking Pack'],
    price: [999, 6999],
    grams: 800,
  },
  {
    art: 'lamp',
    category: 'cat-home-living--lighting',
    code: 'LMP',
    brands: ['ember-dwelling'],
    sellers: ['seller-casa-collective', null],
    nouns: ['Table Lamp', 'Desk Lamp', 'Bedside Lamp', 'Reading Lamp'],
    price: [799, 7999],
    grams: 900,
  },
  {
    art: 'mug',
    category: 'cat-home-living--home-decor',
    code: 'MUG',
    brands: ['ember-dwelling', 'copper-brook'],
    sellers: ['seller-casa-collective'],
    nouns: ['Ceramic Mug', 'Stoneware Mug', 'Travel Mug', 'Espresso Cup Set'],
    price: [299, 1999],
    grams: 380,
  },
  {
    art: 'chair',
    category: 'cat-home-living--home-decor',
    code: 'CHR',
    brands: ['ember-dwelling', 'copper-brook'],
    sellers: ['seller-casa-collective', null],
    nouns: ['Accent Chair', 'Dining Chair', 'Lounge Chair', 'Study Chair'],
    price: [2999, 15999],
    grams: 5200,
  },
  {
    art: 'serum',
    category: 'cat-beauty-personal-care--skincare',
    code: 'SRM',
    brands: ['petal-current'],
    sellers: ['seller-pure-ritual'],
    nouns: ['Barrier Serum', 'Vitamin C Serum', 'Hydrating Serum', 'Night Repair Serum'],
    price: [449, 2999],
    grams: 90,
  },
  {
    art: 'cream',
    category: 'cat-beauty-personal-care--skincare',
    code: 'CRM',
    brands: ['petal-current'],
    sellers: ['seller-pure-ritual'],
    nouns: ['Day Cream', 'Moisturizer', 'Body Butter', 'Eye Cream'],
    price: [349, 2499],
    grams: 150,
  },
  {
    art: 'mat',
    category: 'cat-sports--yoga',
    code: 'MAT',
    brands: ['pace-orbit', 'summit-weft'],
    sellers: ['seller-motion-studio'],
    nouns: ['Yoga Mat', 'Grip Yoga Mat', 'Travel Yoga Mat', 'Exercise Mat'],
    price: [699, 3999],
    grams: 1100,
  },
  {
    art: 'bottle',
    category: 'cat-sports--hydration',
    code: 'BTL',
    brands: ['pace-orbit'],
    sellers: ['seller-motion-studio'],
    nouns: ['Insulated Bottle', 'Sports Bottle', 'Steel Flask', 'Gym Shaker'],
    price: [399, 2499],
    grams: 380,
  },
  {
    art: 'coffee',
    category: 'cat-grocery--coffee-tea',
    code: 'COF',
    brands: ['roast-terrace'],
    sellers: ['seller-daily-pantry'],
    nouns: ['Filter Coffee 250g', 'Arabica Beans 500g', 'Cold Brew Pack', 'Single Origin Roast'],
    price: [249, 1499],
    grams: 300,
  },
  {
    art: 'jar',
    category: 'cat-grocery--pantry',
    code: 'PNT',
    brands: ['orchard-measure', 'roast-terrace'],
    sellers: ['seller-daily-pantry'],
    nouns: ['Wild Honey 500g', 'Peanut Butter Jar', 'Mixed Fruit Jam', 'Organic Jaggery Jar'],
    price: [149, 999],
    grams: 600,
  },
];
const series = [
  'Aurora',
  'Nimbus',
  'Vertex',
  'Solace',
  'Ember',
  'Zephyr',
  'Lumen',
  'Orbit',
  'Cedar',
  'Harbor',
  'Atlas',
  'Juniper',
  'Meridian',
  'Willow',
  'Cobalt',
  'Saffron',
  'Tundra',
  'Mosaic',
  'Pioneer',
  'Echo',
  'Drift',
  'Summit',
  'Canyon',
  'Marlin',
  'Opal',
  'Sierra',
  'Falcon',
  'Indigo',
  'Prism',
  'Terra',
  'Alder',
  'Basil',
  'Coral',
  'Dune',
  'Elm',
  'Fable',
  'Glacier',
  'Haven',
  'Iris',
  'Jasper',
  'Kestrel',
  'Lagoon',
  'Maple',
  'Nova',
  'Onyx',
  'Pebble',
  'Quartz',
  'Raven',
  'Sable',
  'Thistle',
  'Umber',
  'Vista',
  'Wren',
  'Yarrow',
  'Zinnia',
  'Birch',
  'Clover',
  'Delta',
  'Fjord',
  'Garnet',
  'Hazel',
];
const colors = [
  'Midnight Blue',
  'Forest Green',
  'Crimson Red',
  'Sunset Orange',
  'Royal Purple',
  'Ocean Teal',
  'Golden Yellow',
  'Rose Pink',
  'Slate Blue',
  'Sky Blue',
  'Olive Green',
  'Maroon',
];
const stamp = '2026-11-20T10:00:00.000Z';
const perKind = 26;

/** Photo groups for the original sample products. */
export const seedArt: Record<string, ArtKind> = {
  'product-studio-headphones': 'headphones',
  'product-stride-sneakers': 'sneaker',
  'product-terra-lamp': 'lamp',
  'product-glow-serum': 'serum',
  'product-form-yoga-mat': 'mat',
  'product-harvest-coffee': 'coffee',
  'product-axis-watch': 'watch',
  'product-canvas-tote': 'tote',
  'product-flow-bottle': 'bottle',
  'product-classic-cotton-tee': 'tee',
};
const photoOffset = (id: string) => Number(id.match(/^product-demo-(\d+)$/)?.[1] ?? 0);
const photoAlt = (name: string, view: number) => name + ' · Photo ' + (view + 1);

export const mediaFor = (id: string, name: string, art: ArtKind) =>
  [0, 1, 2].map((view) => ({
    id: 'media-' + id + '-' + view,
    src: productPhoto(art, name, photoOffset(id) + view),
    alt: photoAlt(name, view),
    order: view,
  }));

// Preserve uploaded images, gallery ordering, custom captions and deleted products.
export function upgradeProductPhotos(product: ProductRecord) {
  let changed = false;
  for (const item of product.media) {
    if (!item.src.startsWith(artPrefix)) continue;
    const photo = resolveArt(item.src, product.name, photoOffset(product.id));
    if (!photo) continue;
    item.src = photo;
    if (/ · (front view|dark studio view|lifestyle view)$/.test(item.alt))
      item.alt = photoAlt(product.name, item.order);
    changed = true;
  }
  return changed;
}

export function demoCatalog(
  category: (id: string) => string | undefined,
  brand: (slug: string) => string | null,
) {
  const products: ProductRecord[] = [];
  const skus: Sku[] = [];
  const stock: StockRecord[] = [];
  const names = new Set<string>();
  let n = 0;
  // 19 kinds x 26 = 494. The first six kinds get one more product to reach exactly 500.
  for (const [k, kind] of kinds.entries()) {
    const count = perKind + (k < 6 ? 1 : 0);
    const categoryId = category(kind.category);
    if (!categoryId) continue;
    for (let i = 0; i < count; i++, n++) {
      const colour = colors[(i * 5 + k) % colors.length];
      let name = series[(i * 7 + k * 3) % series.length] + ' ' + kind.nouns[i % kind.nouns.length];
      if (names.has(name)) name += ' II';
      names.add(name);
      const id = 'product-demo-' + String(n + 1).padStart(3, '0');
      const code = kind.code + '-' + (7000 + n);
      const skuId = 'sku-' + code.toLowerCase();
      const [low, high] = kind.price;
      const rupees = Math.max(
        99,
        Math.round((low + (((i * 37 + k * 11) % 100) / 100) * (high - low)) / 10) * 10 - 1,
      );
      const mrp =
        i % 4 === 3 ? rupees : Math.round((rupees * (1.12 + ((i + k) % 5) * 0.07)) / 10) * 10 - 1;
      const slot = n % 20;
      const approval: ProductRecord['approval'] =
        slot < 16
          ? 'approved'
          : (['pending-review', 'under-review', 'not-submitted', 'rejected'] as const)[slot - 16];
      const publication: ProductRecord['publication'] =
        slot < 14 ? 'published' : slot === 14 ? 'unpublished' : slot === 15 ? 'archived' : 'draft';
      const quantity = n % 11 === 0 ? 0 : n % 7 === 0 ? 3 : 8 + ((n * 13) % 90);
      const seller = kind.sellers[i % kind.sellers.length];
      const created = new Date(
        Date.parse(stamp) - (1 + (n % 200)) * 86400000 - (n % 17) * 3600000,
      ).toISOString();
      products.push({
        id,
        name,
        slug: name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
        code,
        shortDescription: name + ' in ' + colour.toLowerCase() + '.',
        description:
          name +
          ' in ' +
          colour.toLowerCase() +
          ' brings together reliable quality and considered details.',
        type: 'simple',
        sellerId: seller,
        categoryId,
        brandId: brand(kind.brands[i % kind.brands.length]),
        tags: [kind.art, colour.toLowerCase().replace(/ /g, '-')],
        media: mediaFor(id, name, kind.art),
        videoUrl: '',
        attributeValues: {},
        variantAttributeIds: [],
        skuIds: [skuId],
        approval,
        publication,
        featured: n % 23 === 0,
        visibility: 'public',
        rejectionReason:
          approval === 'rejected'
            ? 'Please provide clearer product specifications and care information.'
            : '',
        scheduledAt: '',
        createdBy: seller ? 'seller' : 'Super Admin',
        createdAt: created,
        updatedAt: created,
        publishedAt: publication === 'published' ? created : null,
        metaTitle: name,
        metaDescription: name + ' available from the marketplace.',
        seoSlug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        socialImage: null,
        physical: true,
        weightGrams: kind.grams,
        dimensionsMm: null,
        fragile: false,
        shippingClass: 'standard',
        handlingDays: 2,
        freeShipping: false,
        returnEligible: true,
        returnDays: 7,
        replacementEligible: true,
        replacementDays: 7,
        refundEligible: true,
        cancellationEligible: true,
        warrantyType: '',
        warrantyDuration: '',
        warranty: '',
        taxClass: 'standard',
        taxInclusive: true,
        hsn: '',
      });
      skus.push({
        id: skuId,
        productId: id,
        code,
        barcode: '',
        combination: {},
        costMinor: Math.round(rupees * 100 * 0.62),
        mrpMinor: mrp * 100,
        sellingMinor: rupees * 100,
        currency: 'INR',
        image: null,
        active: true,
        trackInventory: true,
        lowStockThreshold: 10,
        backorder: false,
        weightGrams: kind.grams,
        dimensionsMm: null,
        createdAt: created,
        updatedAt: created,
      });
      stock.push({ skuId, quantity, location: 'Central demo store', updatedAt: created });
    }
  }
  return { products, skus, stock };
}
