import {
  attributeInputSchema,
  groupInputSchema,
  groupAssignmentSchema,
  mappingsSchema,
  valueInputSchema,
} from '@/modules/admin/attributes/schemas';
import { flags } from '@/modules/admin/attributes/constants';
import {
  isChoice,
  isMultiple,
  isVariantType,
  normalizeValue,
} from '@/modules/admin/attributes/utils/domain';
import type {
  Attribute,
  AttributeAction,
  AttributeRecord,
  AttributeValue,
  CategoryConfiguration,
  EffectiveAttribute,
  Group,
  Mapping,
  MappingInput,
  RecordMeta,
} from '@/modules/admin/attributes/types';
import { deriveCategories, readCategories } from './categories';
import { productAttributeReferences as persistedAttributeReferences } from './product-read';
import { productAttributeReferences as fixtureAttributeReferences } from './catalog';
import { seedAttributes } from './attribute-seed';

const storage = 'commerce-admin-attributes-v1';
type State = ReturnType<typeof seedAttributes>;
type Categories = ReturnType<typeof catalogCategories>;
export const catalogCategories = () => deriveCategories(readCategories());

export class AttributeRuleError extends Error {
  constructor(
    message: string,
    public status = 409,
    public field?: string,
  ) {
    super(message);
  }
}
const rule = (message: string, field?: string): never => {
  throw new AttributeRuleError(message, 409, field);
};
const now = () => new Date().toISOString();
const meta = (record?: RecordMeta) => ({
  id: record?.id ?? crypto.randomUUID(),
  createdAt: record?.createdAt ?? now(),
  updatedAt: now(),
});
const cleanId = (value: string) => value.trim().toLowerCase();

export function readAttributeState(): State {
  const saved = localStorage.getItem(storage);
  return saved === null ? seedAttributes() : (JSON.parse(saved) as State);
}
function persist(state: State) {
  try {
    localStorage.setItem(storage, JSON.stringify(state));
  } catch {
    throw new AttributeRuleError(
      'Browser storage is full or unavailable. Try a smaller swatch image.',
      507,
    );
  }
}
function change<T>(work: (state: State) => T): T {
  const state = structuredClone(readAttributeState());
  const result = work(state);
  persist(state);
  return result;
}
export function getRecord<T extends { id: string }>(items: T[], id: string, label: string): T {
  const record = items.find((item) => item.id === id);
  if (!record) throw new AttributeRuleError(label + ' could not be found.', 404);
  return record;
}
function check<T>(
  result:
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } },
): T {
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new AttributeRuleError(issue.message, 400, issue.path.map(String).join('.'));
}
const references = (id: string) =>
  persistedAttributeReferences(id) ??
  fixtureAttributeReferences.filter((item) => item.attributeId === id);
const eligibleValues = (state: State, id: string) =>
  state.values.filter((value) => value.attributeId === id && value.active);
export const getValues = (state: State, id: string) =>
  state.values
    .filter((value) => value.attributeId === id)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

function isMapped(state: State, id: string, categories: Categories) {
  return state.mappings.some(
    (mapping) =>
      mapping.attributeId === id &&
      categories.some((category) => category.id === mapping.categoryId),
  );
}

export function attributeView(
  state: State,
  record: AttributeRecord,
  categories: Categories,
): Attribute {
  const associated = categories.filter((category) =>
    state.mappings.some(
      (mapping) =>
        mapping.categoryId === category.id &&
        mapping.attributeId === record.id &&
        !mapping.excluded,
    ),
  );
  return {
    ...record,
    groupName: state.groups.find((group) => group.id === record.groupId)?.name ?? '',
    valuesCount: state.values.filter((item) => item.attributeId === record.id).length,
    categoryCount: associated.length,
    categories: associated.map(({ id, name }) => ({ id, name })),
    productCount: new Set(references(record.id).map(({ sku }) => sku)).size,
  };
}

export function groupsView(state: State, categories: Categories): Group[] {
  return state.groups
    .map((group) => {
      const attributes = state.attributes
        .filter((item) => item.groupId === group.id)
        .map((item) => attributeView(state, item, categories))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      return {
        ...group,
        attributes,
        count: attributes.length,
        categories: [
          ...new Map(
            attributes.flatMap(({ categories }) => categories).map((item) => [item.id, item]),
          ).values(),
        ],
      };
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function saveAttribute(body: unknown, id?: string) {
  return change((state) => {
    const previous = id ? getRecord(state.attributes, id, 'Attribute') : undefined;
    const input = check(
      attributeInputSchema.safeParse(
        previous && body && typeof body === 'object' ? { ...previous, ...body } : body,
      ),
    );
    if (input.groupId && !state.groups.some(({ id }) => id === input.groupId))
      rule('Choose an existing attribute group.', 'groupId');
    if (
      state.attributes.some((item) => item.id !== id && cleanId(item.code) === cleanId(input.code))
    )
      rule('This attribute code is already in use.', 'code');
    if (state.attributes.some((item) => item.id !== id && item.slug === input.slug))
      rule('This attribute slug is already in use.', 'slug');
    if (
      previous &&
      previous.inputType !== input.inputType &&
      (getValues(state, previous.id).length ||
        isMapped(state, previous.id, catalogCategories()) ||
        references(previous.id).length)
    ) {
      rule(
        'Remove or migrate dependent values, mappings and product references before changing this input type.',
        'inputType',
      );
    }
    if (
      input.variant &&
      (!isVariantType(input.inputType) || !id || !eligibleValues(state, id).length)
    )
      rule('Add at least one active selectable value before enabling variants.', 'variant');
    if (
      previous &&
      previous.variant &&
      !input.variant &&
      state.mappings.some(
        (item) =>
          item.attributeId === id &&
          item.overrides.variant === true &&
          catalogCategories().some(({ id }) => id === item.categoryId),
      )
    ) {
      rule('Clear category variant overrides before disabling variant eligibility.', 'variant');
    }
    const record = { ...input, ...meta(previous) };
    state.attributes = previous
      ? state.attributes.map((item) => (item.id === id ? record : item))
      : [...state.attributes, record];
    return record;
  });
}

export function duplicateAttribute(id: string) {
  return change((state) => {
    const source = getRecord(state.attributes, id, 'Attribute');
    let number = 1,
      slug = source.slug,
      code = source.code;
    do {
      const suffix = '-copy' + (number === 1 ? '' : '-' + number);
      slug = source.slug.slice(0, 120 - suffix.length).replace(/-$/, '') + suffix;
      code = source.code.slice(0, 42 - suffix.length).replace(/[-_]$/, '') + suffix.toUpperCase();
      number++;
    } while (
      state.attributes.some((item) => item.slug === slug || cleanId(item.code) === cleanId(code))
    );
    const record = { ...source, ...meta(), code, slug, name: source.name.slice(0, 93) + ' (copy)' };
    state.attributes.push(record);
    state.values.push(
      ...getValues(state, id).map((item) => ({ ...item, ...meta(), attributeId: record.id })),
    );
    return record;
  });
}

export function applyAttributeAction(ids: string[], action: AttributeAction) {
  return change((state) => {
    const selected = new Set(ids);
    const records = ids.map((id) => getRecord(state.attributes, id, 'Attribute'));
    if (action === 'delete') {
      const categories = catalogCategories();
      const blocked = records.filter(
        ({ id }) => references(id).length || isMapped(state, id, categories),
      );
      if (blocked.length)
        rule(
          'Remove category mappings or product references before deleting: ' +
            blocked.map(({ name }) => name).join(', ') +
            '.',
        );
      state.attributes = state.attributes.filter(({ id }) => !selected.has(id));
      state.values = state.values.filter(({ attributeId }) => !selected.has(attributeId));
      state.mappings = state.mappings.filter(({ attributeId }) => !selected.has(attributeId));
    } else {
      const flags =
        action === 'activate' || action === 'deactivate'
          ? { active: action === 'activate' }
          : { filterable: action === 'enable-filter' };
      state.attributes = state.attributes.map((item) =>
        selected.has(item.id) ? { ...item, ...flags, updatedAt: now() } : item,
      );
    }
    return { count: selected.size };
  });
}

export function saveGroup(body: unknown, id?: string) {
  return change((state) => {
    const previous = id ? getRecord(state.groups, id, 'Attribute group') : undefined;
    const input = check(
      groupInputSchema.safeParse(
        previous && body && typeof body === 'object' ? { ...previous, ...body } : body,
      ),
    );
    if (state.groups.some((item) => item.id !== id && cleanId(item.code) === cleanId(input.code)))
      rule('This group code is already in use.', 'code');
    if (state.groups.some((item) => item.id !== id && cleanId(item.name) === cleanId(input.name)))
      rule('This group name is already in use.', 'name');
    const record = { ...input, ...meta(previous) };
    state.groups = previous
      ? state.groups.map((item) => (item.id === id ? record : item))
      : [...state.groups, record];
    if (body && typeof body === 'object' && 'attributeIds' in body) {
      const { ids } = check(groupAssignmentSchema.safeParse({ ids: body.attributeIds }));
      applyGroupAssignment(state, record.id, ids);
    }
    return record;
  });
}
export function deleteGroup(id: string) {
  return change((state) => {
    getRecord(state.groups, id, 'Attribute group');
    if (state.attributes.some((item) => item.groupId === id))
      rule('Reassign or ungroup its attributes before deleting this group.');
    state.groups = state.groups.filter((item) => item.id !== id);
    Object.keys(state.groupOrder).forEach((key) => {
      state.groupOrder[key] = state.groupOrder[key].filter((groupId) => groupId !== id);
    });
    return { count: 1 };
  });
}
function applyGroupAssignment(state: State, id: string, ids: string[]) {
  getRecord(state.groups, id, 'Attribute group');
  const order = new Map(ids.map((attributeId, index) => [attributeId, index * 10]));
  ids.forEach((attributeId) => getRecord(state.attributes, attributeId, 'Attribute'));
  state.attributes = state.attributes.map((item) => {
    const rank = order.get(item.id);
    if (rank !== undefined) return { ...item, groupId: id, order: rank, updatedAt: now() };
    if (item.groupId === id) return { ...item, groupId: null, updatedAt: now() };
    return item;
  });
  return { count: ids.length };
}
export function assignGroup(id: string, ids: string[]) {
  return change((state) => applyGroupAssignment(state, id, ids));
}

function writeValue(
  state: State,
  attribute: AttributeRecord,
  body: unknown,
  previous?: AttributeValue,
) {
  if (!isChoice(attribute.inputType)) rule('This input type does not support predefined values.');
  const input = check(valueInputSchema.safeParse(body));
  const normalized = normalizeValue(input.label);
  const existing = getValues(state, attribute.id).filter((item) => item.id !== previous?.id);
  if (existing.some((item) => item.normalized === normalized))
    rule('This normalized value already exists for the attribute.', 'label');
  if (existing.some((item) => cleanId(item.code) === cleanId(input.code)))
    rule('This value code already exists for the attribute.', 'code');
  if (attribute.inputType !== 'color' && (input.hex || input.image))
    rule('Swatches are available for color attributes only.', 'hex');
  if (attribute.inputType === 'color' && !input.hex && !input.image)
    rule('Choose a hex color or upload a swatch image.', 'hex');
  if (input.default && !input.active) rule('An inactive value cannot be the default.', 'default');
  if (attribute.variant && !input.active && !existing.some((item) => item.active))
    rule('Keep at least one active value or disable variant eligibility first.', 'active');
  const item = { ...input, ...meta(previous), attributeId: attribute.id, normalized };
  if (input.default && !isMultiple(attribute.inputType)) {
    state.values = state.values.map((value) =>
      value.attributeId === attribute.id && value.default
        ? { ...value, default: false, updatedAt: now() }
        : value,
    );
  }
  state.values = previous
    ? state.values.map((value) => (value.id === previous.id ? item : value))
    : [...state.values, item];
  return item;
}
export function saveValues(attributeId: string, items: unknown[]) {
  return change((state) => {
    const attribute = getRecord(state.attributes, attributeId, 'Attribute');
    return items.map((item) => writeValue(state, attribute, item));
  });
}
export function updateValue(id: string, body: unknown) {
  return change((state) => {
    const value = getRecord(state.values, id, 'Attribute value');
    return writeValue(
      state,
      getRecord(state.attributes, value.attributeId, 'Attribute'),
      body && typeof body === 'object' ? { ...value, ...body } : body,
      value,
    );
  });
}
export function reorderValues(attributeId: string, ids: string[]) {
  return change((state) => {
    getRecord(state.attributes, attributeId, 'Attribute');
    const current = getValues(state, attributeId);
    if (current.length !== ids.length || current.some((value) => !ids.includes(value.id)))
      rule('Reload the values before reordering.');
    const ranks = new Map(ids.map((id, index) => [id, index * 10]));
    state.values = state.values.map((item) =>
      ranks.has(item.id) ? { ...item, order: ranks.get(item.id)!, updatedAt: now() } : item,
    );
    return { count: ids.length };
  });
}
export function deleteValue(id: string) {
  return change((state) => {
    const value = getRecord(state.values, id, 'Attribute value');
    const attribute = getRecord(state.attributes, value.attributeId, 'Attribute');
    const categories = catalogCategories();
    if (references(attribute.id).some((item) => item.valueIds.includes(id)))
      rule('This value is referenced by product or variant records.');
    if (
      state.mappings.some(
        (item) =>
          item.allowedValueIds?.includes(id) && categories.some(({ id }) => id === item.categoryId),
      )
    )
      rule('Remove this value from category restrictions before deleting it.');
    if (attribute.variant && value.active && eligibleValues(state, value.attributeId).length === 1)
      rule('Keep at least one active value or disable variant eligibility first.');
    state.values = state.values.filter((item) => item.id !== id);
    return { count: 1 };
  });
}

function resolveAttributes(
  state: State,
  category: Categories[number],
  path: Categories[number]['path'],
) {
  const merged = new Map<
    string,
    {
      mapping: Mapping;
      restriction: string[] | null;
      settings: MappingInput['overrides'];
      source: EffectiveAttribute['source'];
    }
  >();
  for (const node of path) {
    for (const mapping of state.mappings.filter((item) => item.categoryId === node.id)) {
      if (mapping.excluded) {
        merged.delete(mapping.attributeId);
        continue;
      }
      const previous = merged.get(mapping.attributeId);
      const old = previous?.restriction ?? null;
      const restriction =
        mapping.allowedValueIds === null
          ? old
          : old === null
            ? mapping.allowedValueIds
            : mapping.allowedValueIds.filter((id) => old.includes(id));
      merged.set(mapping.attributeId, {
        mapping,
        restriction,
        settings: { ...previous?.settings, ...mapping.overrides },
        source: node,
      });
    }
  }
  return [...merged.entries()]
    .flatMap(([attributeId, { mapping, restriction, settings, source }]): EffectiveAttribute[] => {
      const attribute = state.attributes.find((item) => item.id === attributeId);
      if (!attribute?.active) return [];
      const group = state.groups.find((item) => item.id === attribute.groupId) ?? null;
      const values = getValues(state, attributeId).filter(
        (item) => item.active && (restriction === null || restriction.includes(item.id)),
      );
      const config = {
        required: attribute.required,
        filterable: attribute.filterable,
        comparable: attribute.comparable,
        variant: attribute.variant,
        ...settings,
      };
      config.variant = Boolean(
        config.variant && attribute.variant && isVariantType(attribute.inputType) && values.length,
      );
      return [
        {
          attribute,
          group,
          values,
          source,
          inherited: source.id !== category.id,
          flags: config,
          order: mapping.order,
          valueRestriction: restriction,
        },
      ];
    })
    .sort((a, b) => a.order - b.order || a.attribute.name.localeCompare(b.attribute.name));
}

export function categoryConfiguration(
  state: State,
  id: string,
  categories = catalogCategories(),
): CategoryConfiguration {
  const category = getRecord(categories, id, 'Category');
  const path = category.path;
  const orderId = path
    .slice()
    .reverse()
    .find((node) => state.groupOrder[node.id]?.length)?.id;
  return {
    category: { id, name: category.name },
    path,
    direct: state.mappings.filter((item) => item.categoryId === id),
    effective: resolveAttributes(state, category, path),
    inherited: resolveAttributes(state, category, path.slice(0, -1)),
    groupIds: orderId ? state.groupOrder[orderId] : [],
  };
}

export function saveMappings(id: string, body: unknown) {
  return change((state) => {
    const input = check(mappingsSchema.safeParse(body));
    const categories = catalogCategories();
    const current = categoryConfiguration(state, id, categories);
    if (
      new Set(input.mappings.map(({ attributeId }) => attributeId)).size !== input.mappings.length
    )
      rule('An attribute can only be mapped once per category.');
    input.groupIds.forEach((group) => getRecord(state.groups, group, 'Attribute group'));
    input.mappings.forEach((item) => {
      const attr = getRecord(state.attributes, item.attributeId, 'Attribute');
      const inherited = current.inherited.find(({ attribute }) => attribute.id === attr.id);
      const existing = current.direct.find(({ attributeId }) => attributeId === attr.id);
      if (item.excluded) {
        if (!inherited && !existing?.excluded) rule('Only inherited attributes can be excluded.');
        if (
          item.allowedValueIds !== null ||
          flags.some((flag) => item.overrides[flag] !== undefined)
        )
          rule('Exclusions cannot have overrides or value restrictions.');
        return;
      }
      if (!attr.active && !existing) rule('Inactive attributes cannot be assigned.');
      if (
        item.overrides.variant === true &&
        (!attr.variant || !isVariantType(attr.inputType) || !eligibleValues(state, attr.id).length)
      )
        rule(
          'Enable variants on the attribute and add active values before enabling this override.',
        );
      if (item.allowedValueIds !== null) {
        if (!isChoice(attr.inputType)) rule('Only selectable attributes can restrict values.');
        if (!item.allowedValueIds.length)
          rule('Select at least one allowed value or inherit the available values.');
        const values = getValues(state, attr.id);
        if (item.allowedValueIds.some((id) => !values.some((value) => value.id === id)))
          rule('Allowed values must belong to the selected attribute.');
        if (
          inherited?.valueRestriction &&
          item.allowedValueIds.some((id) => !inherited.valueRestriction!.includes(id))
        )
          rule('A child restriction cannot add values excluded by an ancestor.');
      }
    });
    state.mappings = [
      ...state.mappings.filter((item) => item.categoryId !== id),
      ...input.mappings.map((item) => ({
        ...item,
        ...meta(current.direct.find((record) => record.attributeId === item.attributeId)),
        categoryId: id,
      })),
    ];
    state.groupOrder[id] = input.groupIds;
    return categoryConfiguration(state, id, categories);
  });
}
