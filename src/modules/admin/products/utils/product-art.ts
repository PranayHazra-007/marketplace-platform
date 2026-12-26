export const artKinds = [
  'headphones', 'speaker', 'watch', 'phone', 'laptop', 'tv', 'sneaker', 'tee', 'tote', 'backpack',
  'lamp', 'mug', 'chair', 'serum', 'cream', 'mat', 'bottle', 'coffee', 'jar',
] as const;
export type ArtKind = (typeof artKinds)[number];
export const artPrefix = 'generated:';

// The development catalog uses local WebP photos. Each group is numbered from 01.
const counts = {
  backpack: 9, beans: 5, bottle: 5, brew: 5, canvas: 3, chair: 7, coffee: 7,
  cream: 7, desk: 5, earphones: 3, espresso: 5, graphic: 5, headphones: 9,
  henley: 3, hiking: 5, honey: 5, jaggery: 3, jam: 5, lamp: 9, laptop: 9,
  lounge: 7, mat: 7, mug: 7, peanut: 5, phone: 7, polo: 5, runner: 5,
  serum: 7, shaker: 7, shoulder: 7, sling: 3, smartwatch: 11, sneaker: 7,
  soundbar: 5, speaker: 9, steel: 5, stoneware: 3, tee: 7, tote: 9,
  tracker: 5, travel: 5, tv: 9, watch: 9,
};
type PhotoGroup = keyof typeof counts;

const styles: Partial<Record<ArtKind, Record<string, PhotoGroup>>> = {
  headphones: { 'Sport Earphones': 'earphones' },
  speaker: { 'Soundbar Mini': 'soundbar' },
  watch: { 'Smart Watch': 'smartwatch', 'Sport Watch': 'smartwatch', 'Fitness Band Watch': 'tracker' },
  sneaker: { 'Trail Runner Shoes': 'runner', 'Canvas Slip-ons': 'canvas' },
  tee: { 'Graphic Tee': 'graphic', 'Polo Shirt': 'polo', 'Henley Shirt': 'henley' },
  tote: { 'Shoulder Bag': 'shoulder', 'Sling Bag': 'sling' },
  backpack: { 'Hiking Pack': 'hiking' },
  lamp: { 'Desk Lamp': 'desk', 'Reading Lamp': 'desk' },
  mug: { 'Stoneware Mug': 'stoneware', 'Travel Mug': 'travel', 'Espresso Cup Set': 'espresso' },
  chair: { 'Accent Chair': 'lounge', 'Lounge Chair': 'lounge' },
  bottle: { 'Steel Flask': 'steel', 'Gym Shaker': 'shaker' },
  coffee: { 'Arabica Beans': 'beans', 'Cold Brew': 'brew' },
  jar: { 'Peanut Butter': 'peanut', 'Fruit Jam': 'jam', Jaggery: 'jaggery' },
};

export function productPhoto(kind: ArtKind, name: string, offset: number) {
  const style = Object.entries(styles[kind] ?? {}).find(([label]) => name.includes(label));
  const group = style?.[1] ?? (kind === 'jar' ? 'honey' : kind);
  const number = (offset % counts[group]) + 1;
  return '/product-photos/' + group + '-' + String(number).padStart(2, '0') + '.webp';
}

// Orders and other snapshots can still contain generated:kind:hue:view references.
export function resolveArt(reference: string, name = '', offset = 0) {
  const [, kind, , view] = reference.split(':');
  if (!artKinds.includes(kind as ArtKind)) return '';
  return productPhoto(kind as ArtKind, name, offset + (Number(view) || 0));
}
