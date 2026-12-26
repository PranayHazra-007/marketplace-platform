import type { Block, Destination, Section } from '@/modules/admin/cms/shared/types/domain';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { readBrandSnapshot } from './brand-storage';
import { seedBrandRecords } from './brands';
import { deriveCategories, readCategories } from './categories';
import { daysAgo, now } from './clock';
import { executeCms } from './cms-actions';
import { allProducts } from './products';
import { readPromotions } from './promotion-store';

const day = 86_400_000;
const later = (days: number) => new Date(Date.parse(now()) + days * day).toISOString();
const none: Destination = { type: 'None', ref: '' };
let n = 0;
const bid = () => 'blk-' + ++n;
const para = (text: string): Block => ({ id: bid(), type: 'paragraph', text });
const head = (text: string, level = 2): Block => ({ id: bid(), type: 'heading', level, text });
const notice = (): Block =>
  para('Demonstration content. This text is a placeholder and needs review before production use.');
const faq = (items: [string, string][]): Block => ({
  id: bid(),
  type: 'faq',
  items: items.map(([question, answer]) => ({
    id: bid(),
    question,
    answer,
    category: '',
    enabled: true,
  })),
});
const list = (items: string[], ordered = false): Block => ({
  id: bid(),
  type: 'list',
  ordered,
  items,
});
const col = { desktop: 4, tablet: 2, mobile: 2 };

/**
 * Creates the examples through the same commands as the interface, so every record passed the same
 * validation. Only the clock is moved back, to give the history some age.
 */
export function seedCms() {
  readPromotions();
  // Dates are fixed before the clock moves back, so they mean what they say.
  const opens = later(3);
  const closedFrom = later(-60);
  const closedTo = later(-10);
  const run = (command: object) => executeCms(command).id;
  const save = (kind: string, data: unknown, id = '', notes = '') =>
    run({ action: 'save', kind, id, data, revision: null, notes });
  const publish = (id: string) => run({ action: 'publish', id, notes: '' });
  const cats = deriveCategories(readCategories());
  const roots = cats.filter((c) => !c.parentId);
  const kids = (id: string) => cats.filter((c) => c.parentId === id).map((c) => c.id);
  const audio = cats.find((c) => c.name === 'Audio')?.id ?? roots[0].id;
  const products = allProducts().filter(
    (p) => p.approval === 'approved' && p.publication === 'published',
  );
  const inRoot = (id: string) =>
    products
      .filter(
        (p) =>
          p.categoryId === id ||
          kids(id).includes(p.categoryId) ||
          p.categoryId.startsWith(id + '--'),
      )
      .map((p) => p.id);
  const store = readPromotions();
  const promoId = (name: string) => store.promotions.find((p) => p.name === name)?.id ?? '';
  const campaign = store.campaigns.find((c) => c.name === 'Festive Shopping Event');
  const sellers = sellerOptions()
    .filter((x) => x.active)
    .map((x) => x.id);
  const brands = (readBrandSnapshot() ?? seedBrandRecords())
    .filter((b) => b.active)
    .slice(0, 6)
    .map((b) => b.id);
  const photo = (name: string) => '/product-photos/' + name + '.webp';
  const dest = (type: Destination['type'], ref: string): Destination => ({ type, ref });

  const folders = Object.fromEntries(
    ['Banners', 'Products', 'Blog'].map((name) => [
      name,
      run({ action: 'folderSave', id: '', name, parentId: '' }),
    ]),
  );
  const media = (file: string, folder: string, alt: string, tags: string[]) =>
    run({
      action: 'mediaCreate',
      data: {
        name: file + '.webp',
        mime: 'image/webp',
        size: 52000,
        width: 720,
        height: 720,
        duration: 0,
        ref: photo(file),
        alt,
        folderId: folders[folder],
        tags,
      },
    });
  const m = {
    audio: media('headphones-02', 'Banners', 'Over-ear wireless headphones', ['audio', 'hero']),
    tee: media('tee-03', 'Banners', 'A folded graphic t-shirt', ['fashion', 'hero']),
    lamp: media('lamp-04', 'Banners', 'A warm desk lamp', ['home', 'hero']),
    laptop: media('laptop-01', 'Banners', 'A thin laptop open on a desk', ['electronics', 'promo']),
    tote: media('tote-02', 'Banners', 'A canvas tote bag', ['fashion']),
    sneaker: media('sneaker-02', 'Products', 'A pair of running sneakers', ['fashion']),
    coffee: media('coffee-02', 'Blog', 'A bag of roasted coffee beans', ['blog', 'coffee']),
    mug: media('mug-01', 'Blog', 'A stoneware mug', ['blog', 'home']),
    watch: media('watch-01', 'Products', 'A smart watch', ['wearables']),
    speaker: media('speaker-01', 'Banners', 'A compact bluetooth speaker', ['audio']),
    serum: media('serum-01', 'Blog', 'A glass serum bottle', ['beauty']),
    mat: media('mat-02', 'Blog', 'A rolled yoga mat', ['sports']),
  };

  const page = (title: string, slug: string, type: string, blocks: Block[], description = '') =>
    save('page', {
      title,
      slug,
      type,
      shortDescription: description,
      blocks,
      featuredImage: '',
      template: 'Standard',
      demoContent: true,
    });
  const pages = daysAgo(26, () => ({
    about: page(
      'About us',
      'about-us',
      'About',
      [
        head('Who we are'),
        notice(),
        para('We connect independent sellers with customers who want well-made everyday products.'),
        head('What we value', 3),
        list(['Honest product information', 'Fair prices', 'Reliable delivery']),
      ],
      'About the marketplace',
    ),
    contact: page(
      'Contact us',
      'contact-us',
      'Contact',
      [
        head('Get in touch'),
        notice(),
        para(
          'Write to support@example.test or call +91 00000 00000 on weekdays between 10:00 and 18:00. These are fictional contact details.',
        ),
      ],
      'How to reach us',
    ),
    faq: page(
      'Frequently asked questions',
      'faq',
      'FAQ',
      [
        head('Orders and delivery'),
        notice(),
        faq([
          [
            'How long does delivery take?',
            'Most orders arrive in three to seven days, depending on the delivery zone.',
          ],
          ['Can I cancel an order?', 'You can cancel until the order is dispatched.'],
          [
            'How do returns work?',
            'Eligible items can be returned within the period shown on the product page.',
          ],
        ]),
      ],
      'Answers to common questions',
    ),
    help: page(
      'Help center',
      'help-center',
      'Help Center',
      [
        head('How can we help?'),
        notice(),
        para('Browse the guides below or read the frequently asked questions.'),
      ],
      'Guides for customers',
    ),
    shipping: page(
      'Shipping policy',
      'shipping-policy',
      'Policy',
      [
        head('Shipping policy'),
        notice(),
        para(
          'Delivery times and charges depend on your location and the service chosen at checkout.',
        ),
      ],
      'Delivery times and charges',
    ),
    returns: page(
      'Return and refund policy',
      'return-refund-policy',
      'Policy',
      [
        head('Returns and refunds'),
        notice(),
        para(
          'Eligible items can be returned within the stated period. Refunds go back to the original payment method.',
        ),
      ],
      'Returns and refunds',
    ),
    privacy: page(
      'Privacy policy',
      'privacy-policy',
      'Policy',
      [
        head('Privacy policy'),
        notice(),
        para('This sample policy describes how a marketplace might handle customer information.'),
      ],
      'How we handle information',
    ),
    terms: page(
      'Terms and conditions',
      'terms-and-conditions',
      'Policy',
      [
        head('Terms and conditions'),
        notice(),
        para('These sample terms are placeholders for legal text.'),
      ],
      'Terms of use',
    ),
    cancel: page(
      'Cancellation policy',
      'cancellation-policy',
      'Policy',
      [head('Cancellation policy'), notice(), para('Orders can be cancelled before dispatch.')],
      'Cancelling an order',
    ),
    seller: page(
      'Seller guidelines',
      'seller-guidelines',
      'Guidelines',
      [
        head('Selling with us'),
        notice(),
        list(['Describe products accurately', 'Dispatch on time', 'Respond to customers quickly']),
      ],
      'Guidelines for sellers',
    ),
  }));
  const banner = (code: string, name: string, over: Record<string, unknown>) =>
    save('banner', {
      name,
      code,
      placement: 'Homepage Hero',
      desktopImage: '',
      tabletImage: '',
      mobileImage: '',
      alt: '',
      focal: { x: 50, y: 50 },
      heading: '',
      subtitle: '',
      description: '',
      ctaLabel: '',
      cta: none,
      textPosition: 'Left',
      textAlign: 'Left',
      background: '#101a33',
      textColor: '#ffffff',
      overlayColor: '#000000',
      overlayOpacity: 35,
      fit: 'Cover',
      aspect: '16:5',
      order: 1,
      devices: ['Desktop', 'Tablet', 'Mobile'],
      from: '',
      to: '',
      campaignId: '',
      ...over,
    });
  const b = daysAgo(24, () => ({
    audio: banner('HERO-AUDIO', 'Festival audio sale', {
      desktopImage: m.audio,
      tabletImage: m.audio,
      mobileImage: m.audio,
      alt: 'Wireless headphones',
      heading: 'Sound that moves with you',
      subtitle: 'Up to 25% off audio this festive season',
      ctaLabel: 'Shop audio',
      cta: dest('Product Category', audio),
      focal: { x: 50, y: 40 },
      order: 1,
      campaignId: campaign?.id ?? '',
    }),
    fashion: banner('HERO-FASHION', 'New season fashion', {
      desktopImage: m.tee,
      tabletImage: m.tee,
      mobileImage: m.tee,
      alt: 'A folded graphic t-shirt',
      heading: 'Wear the new season',
      subtitle: 'Fresh arrivals from independent sellers',
      ctaLabel: 'Shop fashion',
      cta: dest('Product Category', roots[1].id),
      textPosition: 'Right',
      textAlign: 'Right',
      order: 2,
    }),
    home: banner('HERO-HOME', 'Smart living', {
      desktopImage: m.lamp,
      tabletImage: m.lamp,
      mobileImage: m.lamp,
      alt: 'A warm desk lamp',
      heading: 'Light up your space',
      subtitle: 'Lamps and décor for every corner',
      ctaLabel: 'Shop home',
      cta: dest('Product Category', roots[2].id),
      textPosition: 'Center',
      textAlign: 'Center',
      order: 3,
    }),
    flash: banner('PROMO-FLASH', 'Flash Friday', {
      placement: 'Homepage Promotional Section',
      aspect: '3:1',
      desktopImage: m.laptop,
      tabletImage: m.laptop,
      mobileImage: m.laptop,
      alt: 'A thin laptop',
      heading: 'Flash sale: 30% off selected picks',
      subtitle: 'While units last',
      ctaLabel: 'See the deals',
      cta: campaign ? dest('Promotional Campaign', campaign.id) : none,
      campaignId: campaign?.id ?? '',
    }),
    bar: banner('BAR-SHIPPING', 'Free delivery strip', {
      placement: 'Header Announcement Bar',
      desktopImage: m.tote,
      alt: 'A canvas tote bag',
      heading: 'Free delivery on orders over ₹999',
      ctaLabel: 'Details',
      cta: dest('CMS Page', pages.shipping),
    }),
    spring: banner('SPRING-NEW', 'Spring collection preview', {
      desktopImage: m.sneaker,
      alt: 'Running sneakers',
      heading: 'Spring is coming',
      subtitle: 'A first look at the new collection',
      from: opens,
      order: 4,
    }),
    weekend: banner('WEEKEND', 'Weekend specials', {
      placement: 'Category Page',
      desktopImage: m.speaker,
      alt: 'A compact speaker',
      heading: 'Weekend specials',
      order: 5,
    }),
    autumn: banner('AUTUMN-OLD', 'Autumn clearance', {
      desktopImage: m.mug,
      alt: 'A stoneware mug',
      heading: 'Autumn clearance',
      from: closedFrom,
      to: closedTo,
      order: 6,
    }),
  }));
  const slide = (bannerId: string, order: number) => ({
    id: 'slide-' + order,
    bannerId,
    order,
    enabled: true,
    from: '',
    to: '',
    devices: ['Desktop', 'Tablet', 'Mobile'],
  });
  const slider = daysAgo(23, () =>
    save('slider', {
      name: 'Homepage hero slider',
      placement: 'Homepage Hero',
      autoplay: true,
      interval: 6,
      transition: 'Slide',
      arrows: true,
      dots: true,
      pauseOnHover: true,
      height: { desktop: 'Medium', tablet: 'Medium', mobile: 'Short' },
      items: [slide(b.audio, 1), slide(b.fashion, 2), slide(b.home, 3)],
    }),
  );
  const campaignSlider = save('slider', {
    name: 'Campaign slider (draft)',
    placement: 'Campaign Landing Page',
    autoplay: false,
    interval: 8,
    transition: 'Fade',
    arrows: true,
    dots: true,
    pauseOnHover: true,
    height: { desktop: 'Tall', tablet: 'Medium', mobile: 'Medium' },
    items: [slide(b.flash, 1)],
  });
  void campaignSlider;
  const cc = (name: string, title: string, categoryIds: string[], layout: string) =>
    save('category-collection', {
      name,
      title,
      categoryIds,
      layout,
      columns: { desktop: 6, tablet: 3, mobile: 2 },
      imageStyle: 'Rounded',
      from: '',
      to: '',
    });
  const pc = (name: string, type: string, title: string, over: Record<string, unknown> = {}) =>
    save('product-collection', {
      name,
      type,
      title,
      description: '',
      productIds: [],
      categoryIds: [],
      brandIds: [],
      sellerIds: [],
      minPrice: 0,
      maxPrice: 0,
      minRating: 0,
      stock: 'Any',
      promotion: 'Any',
      sort: 'Collection default',
      max: 8,
      layout: 'Grid',
      columns: col,
      from: '',
      to: '',
      ...over,
    });
  const c = daysAgo(23, () => ({
    electronics: cc(
      'Electronics spotlight',
      'Shop electronics',
      kids(roots[0].id).slice(0, 6),
      'Grid',
    ),
    fashion: cc('Fashion picks', 'Fashion for everyone', kids(roots[1].id).slice(0, 5), 'Carousel'),
    trending: pc('Trending now', 'Trending Products', 'Trending this fortnight'),
    best: pc('Best sellers', 'Best Sellers', 'Customer favourites'),
    fresh: pc('New arrivals', 'New Arrivals', 'Just landed'),
    flash: pc('Flash sale picks', 'Flash Sale Products', 'Flash sale picks'),
    rated: pc('Top rated', 'Top-rated Products', 'Highly rated', { minRating: 4 }),
    discounted: pc('Deals', 'Discounted Products', 'Deals worth a look'),
    handpicked: pc(
      'Hand-picked electronics',
      'Manually Selected Products',
      'Our electronics picks',
      { productIds: inRoot(roots[0].id).slice(0, 6), layout: 'Carousel' },
    ),
  }));
  const promoSection = (name: string, kind: string, over: Record<string, unknown>) =>
    save('promo-section', {
      name,
      kind,
      campaignId: '',
      promotionIds: [],
      bannerIds: [],
      productCollectionId: '',
      title: name,
      text: '',
      ctaLabel: '',
      cta: none,
      countdown: false,
      layout: 'Banner with products',
      policy: 'Hide when unavailable',
      from: '',
      to: '',
      ...over,
    });
  const promos = daysAgo(22, () => ({
    flash: promoSection('Flash sale', 'Flash Sale', {
      campaignId: campaign?.id ?? '',
      promotionIds: [promoId('FLASH30')].filter(Boolean),
      bannerIds: [b.flash],
      productCollectionId: c.flash,
      title: 'Flash sale',
      text: '30% off selected picks. Prices update from the live offer.',
      countdown: true,
      ctaLabel: 'Shop the sale',
      cta: campaign ? dest('Promotional Campaign', campaign.id) : none,
    }),
    festive: promoSection('Festive offers', 'Festival Offer', {
      campaignId: campaign?.id ?? '',
      promotionIds: [promoId('Save 500 on big orders'), promoId('Free delivery')].filter(Boolean),
      title: 'Festive offers',
      text: 'Save more on bigger baskets and get free delivery.',
      layout: 'Offer cards',
      policy: 'Show as unavailable',
    }),
  }));
  const item = (
    id: number,
    label: string,
    destination: Destination,
    parentId = '',
    over: Record<string, unknown> = {},
  ) => ({
    id: 'item-' + id,
    parentId,
    label,
    destination,
    icon: '',
    badge: '',
    order: id,
    visible: true,
    devices: ['Desktop', 'Tablet', 'Mobile'],
    newTab: false,
    categoryIds: [] as string[],
    ...over,
  });
  const menu = (name: string, location: string, items: object[], megaColumns = 4) =>
    save('menu', { name, location, megaColumns, items });
  const menus = daysAgo(21, () => ({
    primary: menu('Primary header', 'Primary Header Menu', [
      item(1, 'Home', dest('Internal Route', '/')),
      item(2, 'Shop', dest('Internal Route', '/products')),
      item(3, roots[0].name, dest('Product Category', roots[0].id), 'item-2'),
      item(4, roots[1].name, dest('Product Category', roots[1].id), 'item-2'),
      item(5, roots[2].name, dest('Product Category', roots[2].id), 'item-2'),
      item(
        6,
        'Offers',
        campaign ? dest('Promotional Campaign', campaign.id) : dest('Internal Route', '/offers'),
        '',
        { badge: 'Sale' },
      ),
      item(7, 'Help', dest('CMS Page', pages.help)),
    ]),
    mega: menu(
      'Category mega menu',
      'Category Mega Menu',
      roots.slice(0, 4).map((r, i) =>
        item(i + 1, r.name, dest('Product Category', r.id), '', {
          categoryIds: kids(r.id).slice(0, 6),
        }),
      ),
      4,
    ),
    mobile: menu('Mobile navigation', 'Mobile Navigation Menu', [
      item(1, 'Shop', dest('Internal Route', '/products')),
      item(
        2,
        'Offers',
        campaign ? dest('Promotional Campaign', campaign.id) : dest('Internal Route', '/offers'),
      ),
      item(3, 'Help', dest('CMS Page', pages.help)),
    ]),
    company: menu('Footer company', 'Footer Menu', [
      item(1, 'About us', dest('CMS Page', pages.about)),
      item(2, 'Frequently asked questions', dest('CMS Page', pages.faq)),
      item(3, 'Help center', dest('CMS Page', pages.help)),
    ]),
    policies: menu('Footer policies', 'Footer Menu', [
      item(1, 'Shipping policy', dest('CMS Page', pages.shipping)),
      item(2, 'Return and refund policy', dest('CMS Page', pages.returns)),
      item(3, 'Privacy policy', dest('CMS Page', pages.privacy)),
      item(4, 'Terms and conditions', dest('CMS Page', pages.terms)),
    ]),
  }));
  const footer = daysAgo(21, () =>
    save('footer', {
      logo: '',
      description: 'A demonstration marketplace with fictional business details.',
      contact: {
        address: '1 Sample Street, Kolkata (fictional)',
        email: 'support@example.test',
        phone: '+91 00000 00000',
        hours: 'Mon–Fri, 10:00–18:00',
      },
      layout: 'Four columns',
      mobileAccordion: true,
      columns: [
        {
          id: 'col-1',
          title: 'Shop',
          enabled: true,
          menuId: '',
          links: roots.slice(0, 4).map((r, i) => ({
            id: 'l-' + i,
            label: r.name,
            destination: dest('Product Category', r.id),
          })),
        },
        { id: 'col-2', title: 'Company', enabled: true, menuId: menus.company, links: [] },
        { id: 'col-3', title: 'Policies', enabled: true, menuId: menus.policies, links: [] },
      ],
      social: [
        { network: 'Instagram', url: 'https://example.com/instagram' },
        { network: 'YouTube', url: 'https://example.com/youtube' },
      ],
      newsletter: {
        enabled: true,
        title: 'Stay in the loop',
        text: 'A preview only. No subscription is created.',
      },
      paymentMethods: ['UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cash on Delivery'],
      showPayments: true,
      shippingInfo: 'Free delivery on orders over ₹999.',
      copyright: '© 2026 Commerce Demo. All rights reserved. Demonstration site.',
    }),
  );
  const blogCats = Object.fromEntries(
    ['Buying guides', 'Lifestyle'].map((name) => [
      name,
      run({ action: 'blogCategorySave', id: '', name, description: '' }),
    ]),
  );
  const article = (
    title: string,
    slug: string,
    excerpt: string,
    categoryId: string,
    image: string,
    blocks: Block[],
    over: Record<string, unknown> = {},
  ) =>
    save('article', {
      title,
      slug,
      excerpt,
      blocks,
      featuredImage: image,
      authorId: 'author-editorial',
      categoryId,
      tags: [],
      relatedProductIds: [],
      relatedCategoryIds: [],
      relatedArticleIds: [],
      demoContent: true,
      ...over,
    });
  const articles = daysAgo(20, () => ({
    headphones: article(
      'How to choose headphones for a daily commute',
      'choose-commute-headphones',
      'Comfort, noise control and battery life matter more than a long feature list.',
      blogCats['Buying guides'],
      m.audio,
      [
        para('This original sample article is demonstration content.'),
        head('Start with comfort'),
        para(
          'Long journeys are easier with a light fit and soft ear cushions. Try to compare weight and clamp force.',
        ),
        head('Think about noise'),
        para('Active noise control helps on trains, while open designs keep you aware of traffic.'),
      ],
      {
        tags: ['audio', 'guide'],
        relatedProductIds: inRoot(roots[0].id).slice(0, 2),
        relatedCategoryIds: [audio],
      },
    ),
    wardrobe: article(
      'Five habits for a wardrobe that lasts',
      'wardrobe-habits',
      'Small routines extend the life of everyday clothes.',
      blogCats.Lifestyle,
      m.tee,
      [
        para('This original sample article is demonstration content.'),
        list(
          [
            'Wash less, air more',
            'Fold knitwear',
            'Repair small tears early',
            'Rotate shoes',
            'Buy for fit',
          ],
          true,
        ),
      ],
      { tags: ['fashion'] },
    ),
    coffee: article(
      'Brewing better coffee at home',
      'better-home-coffee',
      'Fresh beans and the right grind do most of the work.',
      blogCats.Lifestyle,
      m.coffee,
      [
        para('This original sample article is demonstration content.'),
        head('Grind size'),
        para('Match the grind to the method: coarse for French press, fine for espresso.'),
      ],
      { tags: ['coffee'] },
    ),
    lighting: article(
      'Lighting ideas for small spaces',
      'small-space-lighting',
      'Layer light sources instead of relying on one ceiling lamp.',
      blogCats['Buying guides'],
      m.lamp,
      [
        para('This original sample article is demonstration content.'),
        para('Combine a desk lamp, a floor lamp and a warm bulb.'),
      ],
      { tags: ['home'] },
    ),
    draft: article(
      'Yoga mats compared (draft)',
      'yoga-mats-compared',
      'A work-in-progress comparison.',
      blogCats['Buying guides'],
      m.mat,
      [para('This original sample article is demonstration content and is still a draft.')],
    ),
  }));

  // Homepage
  const sec = (
    id: string,
    type: string,
    name: string,
    config: object,
    over: Record<string, unknown> = {},
  ): Section =>
    ({
      id,
      type,
      name,
      title: '',
      subtitle: '',
      description: '',
      enabled: true,
      devices: ['Desktop', 'Tablet', 'Mobile'],
      from: '',
      to: '',
      spacing: 'Comfortable',
      container: 'Default',
      background: 'Default',
      align: 'Left',
      ctaLabel: '',
      cta: none,
      columns: col,
      config,
      ...over,
    }) as Section;
  const base: Section[] = [
    sec(
      'hero',
      'hero-slider',
      'Hero slider',
      { sliderId: slider },
      { container: 'Full width', spacing: 'None' },
    ),
    sec(
      'cats',
      'category-grid',
      'Electronics categories',
      { collectionId: c.electronics },
      { title: 'Shop electronics', columns: { desktop: 6, tablet: 3, mobile: 2 } },
    ),
    sec(
      'trending',
      'trending-products',
      'Trending now',
      { collectionId: c.trending },
      { title: 'Trending now', ctaLabel: 'See all', cta: dest('Internal Route', '/products') },
    ),
    sec(
      'flash',
      'flash-sale-products',
      'Flash sale',
      { promoSectionId: promos.flash },
      { background: 'Muted' },
    ),
    sec(
      'best',
      'best-sellers',
      'Best sellers',
      { collectionId: c.best },
      { title: 'Customer favourites' },
    ),
    sec(
      'benefits',
      'benefits',
      'Why shop with us',
      {
        items: [
          { icon: 'Truck', title: 'Free delivery', text: 'On orders over ₹999' },
          { icon: 'Refresh', title: 'Easy returns', text: 'Within the return window' },
          { icon: 'Shield', title: 'Secure payments', text: 'Simulated in this demo' },
          { icon: 'Headset', title: 'Friendly support', text: 'Weekdays 10:00–18:00' },
        ],
      },
      { background: 'Muted' },
    ),
  ];
  const home = daysAgo(20, () => {
    const id = save('homepage', { sections: base });
    return publish(id);
  });
  daysAgo(12, () => {
    save(
      'homepage',
      {
        sections: [
          ...base.slice(0, 4),
          sec(
            'new',
            'new-arrivals',
            'New arrivals',
            { collectionId: c.fresh },
            { title: 'Just landed' },
          ),
          ...base.slice(4),
        ],
      },
      home,
      'Added new arrivals',
    );
    publish(home);
  });
  daysAgo(5, () => {
    const withBlog: Section[] = [
      ...base.slice(0, 4),
      sec(
        'new',
        'new-arrivals',
        'New arrivals',
        { collectionId: c.fresh },
        { title: 'Just landed' },
      ),
      ...base.slice(4),
      sec(
        'brands',
        'brand-showcase',
        'Brands',
        { brandIds: brands, max: 6 },
        { title: 'Shop by brand' },
      ),
      sec(
        'blog',
        'blog-highlights',
        'From the blog',
        { count: 3, categoryId: '' },
        { title: 'From the blog' },
      ),
      sec(
        'mock-reviews',
        'testimonials',
        'What customers say (sample)',
        {
          items: [
            {
              quote: 'Sample quote for layout only.',
              name: 'Sample customer',
              role: 'Demonstration content',
            },
          ],
        },
        { title: 'Customer stories (sample content)' },
      ),
      sec(
        'news',
        'newsletter',
        'Newsletter preview',
        { buttonLabel: 'Subscribe' },
        { title: 'Stay in the loop' },
      ),
    ];
    // Left as a draft: the published homepage stays one version behind.
    save('homepage', { sections: withBlog }, home, 'Draft: brands, blog and newsletter');
  });

  // Publishing, history and workflow states
  daysAgo(19, () => {
    for (const id of [
      pages.about,
      pages.faq,
      pages.help,
      pages.shipping,
      pages.returns,
      pages.privacy,
      pages.terms,
    ])
      publish(id);
    for (const id of [
      b.audio,
      b.fashion,
      b.home,
      b.flash,
      b.bar,
      b.autumn,
      slider,
      c.electronics,
      c.fashion,
      c.trending,
      c.best,
      c.fresh,
      c.flash,
      c.rated,
      c.discounted,
      c.handpicked,
      promos.flash,
      promos.festive,
      menus.primary,
      menus.mega,
      menus.mobile,
      menus.company,
      menus.policies,
      footer,
    ])
      publish(id);
  });
  daysAgo(16, () => {
    for (const id of [articles.headphones, articles.wardrobe, articles.coffee]) publish(id);
  });
  daysAgo(8, () => {
    const current = executeCms({ action: 'simulate', at: now() }).id;
    void current;
    save(
      'banner',
      {
        name: 'Festival audio sale',
        code: 'HERO-AUDIO',
        placement: 'Homepage Hero',
        desktopImage: m.audio,
        tabletImage: m.audio,
        mobileImage: m.audio,
        alt: 'Wireless headphones',
        focal: { x: 50, y: 40 },
        heading: 'Sound that moves with you — now up to 30% off',
        subtitle: 'Up to 30% off audio this festive season',
        description: '',
        ctaLabel: 'Shop audio',
        cta: dest('Product Category', audio),
        textPosition: 'Left',
        textAlign: 'Left',
        background: '#101a33',
        textColor: '#ffffff',
        overlayColor: '#000000',
        overlayOpacity: 35,
        fit: 'Cover',
        aspect: '16:5',
        order: 1,
        devices: ['Desktop', 'Tablet', 'Mobile'],
        from: '',
        to: '',
        campaignId: campaign?.id ?? '',
      },
      b.audio,
      'Raised the discount',
    );
    publish(b.audio);
  });
  run({ action: 'review', id: pages.seller });
  run({ action: 'review', id: pages.cancel });
  run({ action: 'approve', id: pages.cancel });
  run({
    action: 'schedule',
    id: pages.contact,
    publishAt: later(1),
    unpublishAt: '',
    timeZone: 'Asia/Kolkata',
  });
  run({
    action: 'schedule',
    id: b.spring,
    publishAt: later(3),
    unpublishAt: later(30),
    timeZone: 'Asia/Kolkata',
  });
  run({
    action: 'schedule',
    id: articles.lighting,
    publishAt: later(2),
    unpublishAt: '',
    timeZone: 'Asia/Kolkata',
  });

  // SEO and redirects
  const seo = (
    entityType: string,
    entityId: string,
    title: string,
    description: string,
    over: Record<string, unknown> = {},
  ) =>
    run({
      action: 'seoSave',
      data: {
        entityType,
        entityId,
        title,
        description,
        canonical: '',
        index: true,
        follow: true,
        ogTitle: '',
        ogDescription: '',
        ogImage: '',
        structured: 'None',
        ...over,
      },
    });
  seo(
    'Homepage',
    'homepage',
    'Commerce Store — everyday products from trusted sellers',
    'Shop electronics, fashion, home and more from independent sellers.',
    { structured: 'Organization', ogImage: m.audio },
  );
  seo('CMS Page', pages.about, 'About us', 'Learn about the marketplace.', {
    structured: 'WebPage',
  });
  seo(
    'CMS Page',
    pages.faq,
    'Frequently asked questions',
    'Answers to common questions about orders, delivery and returns.',
    { structured: 'FAQPage' },
  );
  seo('CMS Page', pages.shipping, 'Shipping policy', '');
  seo('CMS Page', pages.returns, 'Shipping policy', 'How returns and refunds work.');
  seo(
    'Blog Article',
    articles.headphones,
    'How to choose headphones for a daily commute',
    'Comfort, noise control and battery life explained.',
    { structured: 'Article', ogImage: m.audio },
  );
  if (campaign)
    seo(
      'Promotional Campaign',
      campaign.id,
      'Festive Shopping Event',
      'Festive offers across electronics, fashion and home.',
    );
  for (const [source, destination] of [
    ['/old-about', '/pages/about-us'],
    ['/deals', '/sale'],
    ['/sale', '/campaigns/festive'],
  ])
    run({
      action: 'redirectSave',
      id: '',
      data: { source, destination, type: 'Permanent (301)', active: true },
    });
  run({
    action: 'redirectSave',
    id: '',
    data: {
      source: '/spring',
      destination: '/collections/spring',
      type: 'Temporary (302)',
      active: false,
    },
  });
  void sellers;
}
