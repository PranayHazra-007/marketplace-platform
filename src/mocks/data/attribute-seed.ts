import type {
  AttributeGroup,
  AttributeRecord,
  AttributeValue,
  InputType,
  Mapping,
  FieldConfig,
} from '@/modules/admin/attributes/types';
import { defaultConfig, normalizeValue } from '@/modules/admin/attributes/utils/domain';

const date = '2026-07-01T09:00:00.000Z';
const stamp = (id: string) => ({ id, createdAt: date, updatedAt: date });
const groups: AttributeGroup[] = [
  ['general', 'General information'],
  ['technical', 'Technical specifications'],
  ['display', 'Display specifications'],
  ['power', 'Battery & power'],
  ['fabric', 'Material & fabric'],
  ['dimensions', 'Dimensions & weight'],
  ['connectivity', 'Connectivity'],
  ['warranty', 'Warranty & certification'],
  ['beauty', 'Beauty specifications'],
].map(([id, name], index) => ({
  ...stamp(id),
  name,
  code: id.toUpperCase(),
  description: 'Product fields for ' + name.toLowerCase() + '.',
  order: index * 10,
  active: true,
}));

type Seed = [
  id: string,
  name: string,
  input: InputType,
  group: string,
  labels?: string[],
  options?: { variant?: boolean; active?: boolean; config?: FieldConfig },
];
const definitions: Seed[] = [
  [
    'ram',
    'RAM',
    'select',
    'technical',
    ['4 GB', '6 GB', '8 GB', '12 GB', '16 GB'],
    { variant: true },
  ],
  [
    'storage',
    'Storage',
    'select',
    'technical',
    ['64 GB', '128 GB', '256 GB', '512 GB'],
    { variant: true },
  ],
  ['processor', 'Processor', 'text', 'technical'],
  [
    'battery',
    'Battery capacity',
    'measurement',
    'power',
    undefined,
    { config: { kind: 'number', unit: 'mAh', min: 0, precision: 0, placeholder: '5000' } },
  ],
  [
    'screen',
    'Screen size',
    'decimal',
    'display',
    undefined,
    { config: { kind: 'number', unit: 'inches', min: 0, precision: 2, placeholder: '6.5' } },
  ],
  ['resolution', 'Resolution', 'select', 'display', ['HD', 'Full HD', 'Quad HD', '4K']],
  [
    'connectivity',
    'Connectivity options',
    'checkbox',
    'connectivity',
    ['Wi-Fi', 'Bluetooth', '5G', 'NFC'],
  ],
  ['warranty', 'Warranty', 'select', 'warranty', ['6 months', '1 year', '2 years']],
  ['origin', 'Country of origin', 'text', 'general'],
  [
    'size',
    'Clothing size',
    'select',
    'fabric',
    ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    { variant: true },
  ],
  ['color', 'Color', 'color', 'fabric', ['Black', 'White', 'Blue', 'Red'], { variant: true }],
  ['fabric', 'Fabric', 'select', 'fabric', ['Cotton', 'Linen', 'Wool', 'Polyester']],
  ['material', 'Material', 'select', 'fabric', ['Cotton', 'Leather', 'Wood', 'Steel', 'Glass']],
  ['fit', 'Fit', 'radio', 'fabric', ['Regular', 'Slim', 'Relaxed']],
  ['pattern', 'Pattern', 'select', 'fabric', ['Solid', 'Striped', 'Printed'], { active: false }],
  [
    'shoe-size',
    'Shoe size',
    'select',
    'fabric',
    ['UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'],
    { variant: true },
  ],
  ['sole', 'Sole material', 'select', 'fabric', ['Rubber', 'EVA', 'Leather']],
  ['closure', 'Closure type', 'radio', 'fabric', ['Lace-up', 'Slip-on', 'Buckle']],
  [
    'dimensions',
    'Dimensions',
    'text',
    'dimensions',
    undefined,
    { config: { kind: 'text', placeholder: 'Length × width × height' } },
  ],
  [
    'weight',
    'Weight',
    'measurement',
    'dimensions',
    undefined,
    { config: { kind: 'number', unit: 'kg', min: 0, precision: 2, placeholder: '' } },
  ],
  ['finish', 'Finish', 'select', 'fabric', ['Matte', 'Gloss', 'Natural']],
  [
    'skin',
    'Skin type',
    'multiselect',
    'beauty',
    ['Dry', 'Normal', 'Oily', 'Sensitive', 'Combination'],
  ],
  [
    'volume',
    'Volume',
    'measurement',
    'beauty',
    undefined,
    { config: { kind: 'number', unit: 'ml', min: 0, precision: 1, placeholder: '' } },
  ],
  ['ingredients', 'Ingredients', 'textarea', 'beauty'],
  ['fragrance', 'Fragrance', 'select', 'beauty', ['Fragrance-free', 'Citrus', 'Floral']],
  ['resistant', 'Water resistant', 'boolean', 'technical'],
  ['manufactured', 'Manufacturing date', 'date', 'general'],
  [
    'wattage',
    'Wattage',
    'number',
    'power',
    undefined,
    { config: { kind: 'number', unit: 'W', min: 0, placeholder: '' } },
  ],
];
const attrs: AttributeRecord[] = definitions.map(
  ([id, name, inputType, groupId, , options], index) => ({
    ...stamp(id),
    name,
    code: id.toUpperCase(),
    slug: id,
    groupId,
    inputType,
    description: 'Catalog definition for ' + name.toLowerCase() + '.',
    config: options?.config ?? defaultConfig(inputType),
    help: 'Choose or enter the value shown in the product specifications.',
    required: false,
    filterable: ['ram', 'storage', 'size', 'color', 'material', 'skin'].includes(id),
    searchable: id === 'processor',
    comparable: true,
    variant: options?.variant ?? false,
    specifications: true,
    order: index * 10,
    active: options?.active ?? true,
  }),
);
const hexes = ['#172033', '#ffffff', '#3759e8', '#db3954'];
const values: AttributeValue[] = definitions.flatMap(([id, , , , labels]) =>
  (labels ?? []).map((label, index) => ({
    ...stamp(id + '-v' + (index + 1)),
    attributeId: id,
    label,
    code: 'V' + (index + 1),
    normalized: normalizeValue(label),
    hex: id === 'color' ? hexes[index] : '',
    image: null,
    order: index * 10,
    default: id === 'warranty' && index === 1,
    active: !(id === 'color' && index === 3),
  })),
);
const assignments: [string, string[]][] = [
  ['cat-electronics', ['warranty', 'origin', 'resistant']],
  ['cat-electronics--mobiles', ['ram', 'storage', 'processor', 'battery']],
  [
    'cat-electronics--mobiles--smartphones',
    ['screen', 'resolution', 'connectivity', 'manufactured'],
  ],
  ['cat-fashion', ['size', 'color', 'fabric', 'material', 'fit', 'pattern']],
  ['cat-fashion--men--footwear', ['shoe-size', 'sole', 'closure']],
  ['cat-home-living', ['material', 'dimensions', 'weight', 'finish', 'wattage']],
  ['cat-beauty-personal-care', ['skin', 'volume', 'ingredients', 'fragrance']],
];
const mappings: Mapping[] = assignments.flatMap(([categoryId, ids]) =>
  ids.map((attributeId, index) => ({
    ...stamp(categoryId + '--' + attributeId),
    categoryId,
    attributeId,
    order: index * 10,
    excluded: false,
    overrides: ['ram', 'storage', 'size', 'shoe-size', 'color'].includes(attributeId)
      ? { required: true }
      : {},
    allowedValueIds: null,
  })),
);
mappings.push({
  ...stamp('footwear-hide-size'),
  categoryId: 'cat-fashion--men--footwear',
  attributeId: 'size',
  order: 0,
  excluded: true,
  overrides: {},
  allowedValueIds: null,
});

export const seedAttributes = () => ({
  attributes: attrs,
  groups,
  values,
  mappings,
  groupOrder: {} as Record<string, string[]>,
});
