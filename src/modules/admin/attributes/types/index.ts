import type { attributeActions, attributeSorts, flags, inputTypes } from '../constants';

export type InputType = (typeof inputTypes)[number];
export type Flag = (typeof flags)[number];
export type FieldConfig =
  | { kind: 'text'; default?: string; minLength?: number; maxLength?: number; placeholder: string }
  | {
      kind: 'number';
      default?: number;
      min?: number;
      max?: number;
      precision?: number;
      unit: string;
      placeholder: string;
    }
  | { kind: 'choice'; placeholder: string }
  | { kind: 'boolean'; default?: boolean }
  | { kind: 'date'; default?: string; min?: string; max?: string };
export type AttributeInput = Record<Flag, boolean> & {
  name: string;
  code: string;
  slug: string;
  description: string;
  groupId: string | null;
  inputType: InputType;
  config: FieldConfig;
  help: string;
  searchable: boolean;
  specifications: boolean;
  order: number;
  active: boolean;
};
export type GroupInput = {
  name: string;
  code: string;
  description: string;
  order: number;
  active: boolean;
};
export type ValueInput = {
  label: string;
  code: string;
  hex: string;
  image: string | null;
  order: number;
  active: boolean;
  default: boolean;
};
export type RecordMeta = { id: string; createdAt: string; updatedAt: string };
export type AttributeRecord = AttributeInput & RecordMeta;
export type AttributeGroup = GroupInput & RecordMeta;
export type AttributeValue = ValueInput & RecordMeta & { attributeId: string; normalized: string };
export type CategoryRef = { id: string; name: string };
export type Attribute = AttributeRecord & {
  groupName: string;
  valuesCount: number;
  categoryCount: number;
  categories: CategoryRef[];
  productCount: number;
};
export type Group = AttributeGroup & {
  count: number;
  categories: CategoryRef[];
  attributes: Attribute[];
};
export type MappingInput = {
  attributeId: string;
  excluded: boolean;
  overrides: Partial<Record<Flag, boolean>>;
  allowedValueIds: string[] | null;
  order: number;
};
export type Mapping = MappingInput & RecordMeta & { categoryId: string };
export type MappingUpdate = { mappings: MappingInput[]; groupIds: string[] };
export type EffectiveAttribute = {
  attribute: AttributeRecord;
  group: AttributeGroup | null;
  values: AttributeValue[];
  source: CategoryRef;
  inherited: boolean;
  flags: Record<Flag, boolean>;
  order: number;
  valueRestriction: string[] | null;
};
export type CategoryConfiguration = {
  category: CategoryRef;
  path: CategoryRef[];
  direct: Mapping[];
  effective: EffectiveAttribute[];
  inherited: EffectiveAttribute[];
  groupIds: string[];
};
export type AttributeDetails = {
  attribute: Attribute;
  values: AttributeValue[];
  mappings: Mapping[];
};
export type AttributeSummary = {
  total: number;
  active: number;
  inactive: number;
  groups: number;
  variants: number;
  filterable: number;
  unmapped: number;
};
export type AttributeSort = (typeof attributeSorts)[number];
export type AttributeAction = (typeof attributeActions)[number];
export type AttributeFilters = {
  search: string;
  group: string;
  type: string;
  category: string;
  status: 'all' | 'active' | 'inactive';
  variant: 'all' | 'yes' | 'no';
  filterable: 'all' | 'yes' | 'no';
  sort: AttributeSort;
  direction: 'asc' | 'desc';
  page: number;
  pageSize: number;
};
export type AttributeList = { items: Attribute[]; total: number; page: number; pageSize: number };
export type NumberText = string;
export type ProductFieldValue = string | boolean | string[];
export type VariantChoice = {
  attributeId: string;
  attributeName: string;
  attributeCode: string;
  values: Pick<AttributeValue, 'id' | 'label' | 'code'>[];
};
export type VariantCombination = { key: string; label: string; sku: string };
export type VariantDraft = {
  sku: string;
  barcode: string;
  regular: NumberText;
  selling: NumberText;
  stock: NumberText;
  image: string | null;
  active: boolean;
};
