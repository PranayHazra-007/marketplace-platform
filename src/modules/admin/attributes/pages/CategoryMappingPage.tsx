import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Plus, Save, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { queryCategories } from '@/modules/admin/categories/hooks/use-categories';
import type { Category } from '@/modules/admin/categories/types';
import { AttributePage, Section, UnsavedWarning } from '../components/Common';
import {
  CategorySelect,
  CategoryTreePicker,
} from '../components/category-mapping/CategorySelector';
import { ProductFormPreview } from '../components/category-mapping/ProductFormPreview';
import { attributesPath, flags, flagLabels, inputLabels } from '../constants';
import { allAttributeQuery, attributeQueries, useAttributeMutation } from '../hooks/use-attributes';
import { attributeService } from '../services/attributes';
import type {
  Attribute,
  CategoryConfiguration,
  Group,
  MappingInput,
  MappingUpdate,
} from '../types';
import { isChoice, isVariantType } from '../utils/domain';

export default function CategoryMappingPage() {
  const { categoryId = '' } = useParams();
  const categories = useQuery(queryCategories.tree()),
    all = useQuery(allAttributeQuery()),
    groups = useQuery(attributeQueries.groups());
  const configuration = useQuery({
    ...attributeQueries.configuration(categoryId),
    enabled: Boolean(categoryId),
  });
  const failed = [categories, all, groups, ...(categoryId ? [configuration] : [])].find(
    (query) => query.isError,
  );
  return (
    <AttributePage
      title="Category attribute mapping"
      description="Assign catalog fields and manage category inheritance."
      actions={
        categoryId ? (
          <Button asChild variant="outline">
            <Link to={'/admin/categories/' + categoryId}>View category</Link>
          </Button>
        ) : undefined
      }
    >
      {failed ? (
        <ErrorState
          message={failed.error?.message ?? 'Unable to load category mappings.'}
          onRetry={() => void failed.refetch()}
        />
      ) : !categories.data || !all.data || !groups.data || (categoryId && !configuration.data) ? (
        <LoadingSkeleton label="Loading category mappings" />
      ) : (
        <div className="attribute-mapping-grid">
          <Section title="Categories">
            <CategoryTreePicker categories={categories.data} current={categoryId} />
          </Section>
          {configuration.data ? (
            <MappingEditor
              key={categoryId}
              configuration={configuration.data}
              catalog={categories.data}
              attributes={all.data}
              groups={groups.data}
            />
          ) : (
            <div className="surface">
              <EmptyState
                title="Select a category"
                description="Choose a category in the hierarchy to manage its attribute mappings."
              />
            </div>
          )}
        </div>
      )}
    </AttributePage>
  );
}

const asInput = ({
  attributeId,
  excluded,
  overrides,
  allowedValueIds,
  order,
}: MappingInput): MappingInput => ({ attributeId, excluded, overrides, allowedValueIds, order });

function MappingEditor({
  configuration,
  catalog,
  attributes,
  groups,
}: {
  configuration: CategoryConfiguration;
  catalog: Category[];
  attributes: Attribute[];
  groups: Group[];
}) {
  const id = configuration.category.id;
  const client = useQueryClient();
  const [draft, setDraft] = useState<MappingInput[]>(() => configuration.direct.map(asInput));
  const [groupIds, setGroupIds] = useState(configuration.groupIds);
  const [source, setSource] = useState('');
  const [sourceBusy, setSourceBusy] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [newAttribute, setNewAttribute] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const committed = useRef(false);
  const save = useAttributeMutation(
    (update: MappingUpdate) => attributeService.saveMappings(id, update),
    'Category mappings saved',
  );
  const mapById = new Map(attributes.map((item) => [item.id, item]));
  const inheritedById = new Map(configuration.inherited.map((item) => [item.attribute.id, item]));
  const current = new Map(draft.map((item) => [item.attributeId, item]));
  const groupOptions = [
    ...groupIds,
    ...groups.map(({ id }) => id).filter((id) => !groupIds.includes(id)),
  ].filter((id) => groups.some((item) => item.id === id));
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(configuration.direct.map(asInput)) ||
    JSON.stringify(groupIds) !== JSON.stringify(configuration.groupIds);

  function assignment(attributeId: string, excluded = false): MappingInput {
    const parent = inheritedById.get(attributeId);
    return {
      attributeId,
      excluded,
      overrides: {},
      allowedValueIds: null,
      order: parent?.order ?? (draft.at(-1)?.order ?? -10) + 10,
    };
  }
  function add(ids: string[]) {
    setDraft((old) => {
      const found = new Set(old.map(({ attributeId }) => attributeId));
      const fresh = ids.filter((id) => !found.has(id));
      return [
        ...old,
        ...fresh.map((id, index) => ({
          ...assignment(id),
          order: (old.at(-1)?.order ?? -10) + (index + 1) * 10,
        })),
      ];
    });
  }
  function move(index: number, offset: number) {
    setDraft((old) => {
      const next = old.slice();
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next.map((record, index) => ({ ...record, order: index * 10 }));
    });
  }
  function moveGroup(index: number, offset: number) {
    const next = groupOptions.slice();
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setGroupIds(next);
  }
  async function copy() {
    if (!source) return;
    setSourceBusy(true);
    setSourceError('');
    try {
      const from = await client.fetchQuery({
        ...attributeQueries.configuration(source),
        staleTime: 0,
      });
      const additions = from.direct.filter(
        (item) =>
          !current.has(item.attributeId) &&
          (item.excluded
            ? inheritedById.has(item.attributeId)
            : mapById.get(item.attributeId)?.active),
      );
      const next = additions.map((record) => {
        const result = asInput(record),
          allowed = inheritedById.get(record.attributeId)?.valueRestriction;
        if (allowed && result.allowedValueIds) {
          const limited = result.allowedValueIds.filter((item) => allowed.includes(item));
          result.allowedValueIds = limited.length ? limited : null;
        }
        return result;
      });
      setDraft((old) => [...old, ...next]);
      if (!next.length) setSourceError('There are no new compatible direct mappings to copy.');
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Unable to copy mappings.');
    } finally {
      setSourceBusy(false);
    }
  }
  return (
    <div className="attribute-stack">
      <Section title={configuration.category.name}>
        <nav className="attribute-inline" aria-label="Selected category path">
          {configuration.path.map(({ id, name }, index) => (
            <span key={id}>
              {index > 0 && ' / '}
              <Link className="attribute-link" to={attributesPath + '/category-mapping/' + id}>
                {name}
              </Link>
            </span>
          ))}
        </nav>
        <div className="attribute-fields">
          <label className="form-field">
            Assign attribute
            <FilterDropdown
              aria-label="Assign attribute"
              value={newAttribute}
              onChange={(event) => setNewAttribute(event.target.value)}
            >
              <option value="">Select an active attribute</option>
              {attributes
                .filter((item) => item.active && !current.has(item.id))
                .map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </FilterDropdown>
          </label>
          <label className="form-field">
            Assign attribute group
            <FilterDropdown
              aria-label="Assign attribute group"
              value={newGroup}
              onChange={(event) => setNewGroup(event.target.value)}
            >
              <option value="">Select an active group</option>
              {groups
                .filter((item) => item.active)
                .map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </FilterDropdown>
          </label>
          <div>
            <Button permission="catalog.attributes.update"
              variant="outline"
              disabled={!newAttribute}
              onClick={() => {
                add([newAttribute]);
                setNewAttribute('');
              }}
            >
              <Plus /> Assign attribute
            </Button>
          </div>
          <div>
            <Button permission="catalog.attributes.update"
              variant="outline"
              disabled={
                !groups
                  .find(({ id }) => id === newGroup)
                  ?.attributes.some((item) => item.active && !current.has(item.id))
              }
              onClick={() => {
                add(
                  groups
                    .find(({ id }) => id === newGroup)
                    ?.attributes.filter((item) => item.active)
                    .map(({ id }) => id) ?? [],
                );
                setNewGroup('');
              }}
            >
              <Plus /> Assign group
            </Button>
          </div>
        </div>
      </Section>
      <Section title="Direct assignments and overrides">
        {!draft.length && <p className="muted">No local mappings saved or drafted.</p>}
        {draft.map((item, index) => {
          const attr = mapById.get(item.attributeId);
          return (
            <div className="attribute-mapping-row" key={item.attributeId}>
              <div className="attribute-inline">
                <strong>{attr?.name ?? item.attributeId}</strong>
                <span className="muted">
                  {item.excluded
                    ? 'Excluded locally'
                    : inheritedById.has(item.attributeId)
                      ? 'Local override'
                      : 'Direct assignment'}
                </span>
                <div className="attribute-inline attribute-push">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'Move ' + attr?.name + ' up'}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'Move ' + attr?.name + ' down'}
                    disabled={index === draft.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'Remove local mapping for ' + attr?.name}
                    onClick={() =>
                      setDraft((old) =>
                        old.filter((entry) => entry.attributeId !== item.attributeId),
                      )
                    }
                  >
                    <X />
                  </Button>
                </div>
              </div>
              {attr && !item.excluded && (
                <MappingOverrides
                  item={item}
                  attribute={attr}
                  inheritedRestriction={
                    inheritedById.get(item.attributeId)?.valueRestriction ?? null
                  }
                  update={(update) =>
                    setDraft((old) =>
                      old.map((entry) =>
                        entry.attributeId === item.attributeId ? { ...entry, ...update } : entry,
                      ),
                    )
                  }
                />
              )}
            </div>
          );
        })}
      </Section>
      <Section title="Inherited attributes">
        {!configuration.inherited.length ? (
          <p className="muted">No active attributes are inherited from ancestor categories.</p>
        ) : (
          <ul className="attribute-record-list">
            {configuration.inherited.map(({ attribute, source, flags: rules }) => (
              <li key={attribute.id}>
                <strong>{attribute.name}</strong>
                <span className="muted">
                  From {source.name}
                  {rules.required ? ' · Required' : ''}
                </span>
                <Button permission="catalog.attributes.update"
                  size="sm"
                  variant="outline"
                  disabled={current.has(attribute.id)}
                  onClick={() => add([attribute.id])}
                >
                  Override {attribute.name}
                </Button>
                <Button permission="catalog.attributes.update"
                  size="sm"
                  variant="ghost"
                  disabled={current.get(attribute.id)?.excluded === true}
                  onClick={() =>
                    setDraft((old) => [
                      ...old.filter(({ attributeId }) => attributeId !== attribute.id),
                      assignment(attribute.id, true),
                    ])
                  }
                >
                  Exclude {attribute.name}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Copy mappings">
        <p className="muted">
          Copy compatible direct mappings from another category into this draft. Existing local
          overrides are kept.
        </p>
        <CategorySelect
          id={source}
          categories={catalog.filter((item) => item.id !== id)}
          onChange={setSource}
          label="Source category"
        />
        {sourceError && (
          <p className="form-error" role="alert">
            {sourceError}
          </p>
        )}
        <div>
          <Button permission="catalog.attributes.update" variant="outline" disabled={!source || sourceBusy} onClick={() => void copy()}>
            <Copy /> {sourceBusy ? 'Copying…' : 'Copy direct mappings'}
          </Button>
        </div>
      </Section>
      <Section title="Group display order">
        <ol className="attribute-record-list">
          {groupOptions.map((groupId, index) => (
            <li key={groupId}>
              <strong>{groups.find((g) => g.id === groupId)?.name}</strong>
              <span className="muted">Position {index + 1}</span>
              <Button
                variant="ghost"
                size="icon"
                disabled={index === 0}
                aria-label={'Move group ' + groups.find((g) => g.id === groupId)?.name + ' up'}
                onClick={() => moveGroup(index, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={index === groupOptions.length - 1}
                aria-label={'Move group ' + groups.find((g) => g.id === groupId)?.name + ' down'}
                onClick={() => moveGroup(index, 1)}
              >
                <ArrowDown />
              </Button>
            </li>
          ))}
        </ol>
      </Section>
      {save.error && (
        <p className="form-error" role="alert">
          {save.error.message}
        </p>
      )}
      <div className="attribute-actions">
        <Button
          variant="outline"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setDraft(configuration.direct.map(asInput));
            setGroupIds(configuration.groupIds);
            save.reset();
          }}
        >
          Reset draft
        </Button>
        <Button permission="catalog.attributes.update"
          disabled={!dirty || save.isPending}
          onClick={() =>
            save.mutate(
              { mappings: draft, groupIds },
              {
                onSuccess: (saved) => {
                  setDraft(saved.direct.map(asInput));
                  setGroupIds(saved.groupIds);
                },
              },
            )
          }
        >
          <Save />
          {save.isPending ? 'Saving…' : 'Save mappings'}
        </Button>
      </div>
      {dirty && (
        <p className="muted">The effective list and product form preview use the saved mappings.</p>
      )}
      <Section title="Effective attributes">
        {!configuration.effective.length ? (
          <p className="muted">No active attributes apply to this category.</p>
        ) : (
          <ul className="attribute-record-list">
            {configuration.effective.map(({ attribute, source, inherited, flags, values }) => (
              <li key={attribute.id}>
                <Link className="attribute-link" to={attributesPath + '/' + attribute.id}>
                  {attribute.name}
                </Link>
                <span className="muted">
                  {inherited ? 'Inherited from ' + source.name : 'Direct'} ·{' '}
                  {inputLabels[attribute.inputType]}
                </span>
                {flags.required && <span className="attribute-chip">Required</span>}
                {flags.variant && (
                  <span className="attribute-chip">Variant · {values.length} options</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <ProductFormPreview
        key={JSON.stringify(
          configuration.effective.map(({ attribute, order, flags, values }) => [
            attribute.id,
            attribute.updatedAt,
            order,
            flags,
            values.map(({ updatedAt }) => updatedAt),
          ]),
        )}
        items={configuration.effective}
        groupIds={configuration.groupIds}
      />
      <UnsavedWarning dirty={dirty} pending={save.isPending} committed={committed} />
    </div>
  );
}

function MappingOverrides({
  item,
  attribute,
  inheritedRestriction,
  update,
}: {
  item: MappingInput;
  attribute: Attribute;
  inheritedRestriction: string[] | null;
  update: (value: Partial<MappingInput>) => void;
}) {
  const values = useQuery({
    ...attributeQueries.values(attribute.id),
    enabled: isChoice(attribute.inputType),
  });
  const options =
    values.data?.filter(
      (value) => value.active && (!inheritedRestriction || inheritedRestriction.includes(value.id)),
    ) ?? [];
  return (
    <div className="attribute-stack">
      <div className="attribute-fields attribute-override-fields">
        {flags.map((flag) => (
          <label className="form-field" key={flag}>
            {flagLabels[flag]}
            <FilterDropdown
              aria-label={attribute.name + ' ' + flagLabels[flag]}
              value={item.overrides[flag] === undefined ? '' : String(item.overrides[flag])}
              onChange={(event) => {
                const next = { ...item.overrides };
                if (!event.target.value) delete next[flag];
                else next[flag] = event.target.value === 'true';
                update({ overrides: next });
              }}
            >
              <option value="">Inherit default</option>
              <option
                value="true"
                disabled={
                  flag === 'variant' && (!attribute.variant || !isVariantType(attribute.inputType))
                }
              >
                Yes
              </option>
              <option value="false">No</option>
            </FilterDropdown>
          </label>
        ))}
      </div>
      {isChoice(attribute.inputType) && (
        <details className="attribute-preview-group" open={item.allowedValueIds !== null}>
          <summary>Allowed values</summary>
          {values.isError ? (
            <ErrorState message={values.error.message} onRetry={() => void values.refetch()} />
          ) : values.isPending ? (
            <LoadingSkeleton label="Loading allowed values" />
          ) : (
            <div className="attribute-stack">
              <div className="attribute-option-grid">
                {options.map((value) => (
                  <label className="attribute-option" key={value.id}>
                    <input
                      type="checkbox"
                      checked={item.allowedValueIds?.includes(value.id) ?? true}
                      onChange={(event) => {
                        const next = item.allowedValueIds ?? options.map(({ id }) => id);
                        update({
                          allowedValueIds: event.target.checked
                            ? [...next, value.id]
                            : next.filter((id) => id !== value.id),
                        });
                      }}
                    />{' '}
                    {value.label}
                  </label>
                ))}
              </div>
              <div>
                <Button permission="catalog.attributes.update"
                  size="sm"
                  variant="outline"
                  disabled={item.allowedValueIds === null}
                  onClick={() => update({ allowedValueIds: null })}
                >
                  Use inherited available values
                </Button>
              </div>
            </div>
          )}
        </details>
      )}
    </div>
  );
}
