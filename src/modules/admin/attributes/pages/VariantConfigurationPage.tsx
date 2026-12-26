import { useQuery } from '@tanstack/react-query';
import { ImagePlus, Layers3 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, EmptyState, LoadingSkeleton } from '@/components/feedback/States';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';
import { queryCategories } from '@/modules/admin/categories/hooks/use-categories';
import { AttributePage, Field, Section } from '../components/Common';
import { CategorySelect } from '../components/category-mapping/CategorySelector';
import { variantHardLimit } from '../constants';
import { attributeQueries } from '../hooks/use-attributes';
import type { EffectiveAttribute, VariantCombination, VariantDraft } from '../types';
import { combinationCount, generateCombinations } from '../utils/domain';

export default function VariantConfigurationPage() {
  const [id, setId] = useState('');
  const categories = useQuery(queryCategories.tree());
  const effective = useQuery({ ...attributeQueries.effective(id), enabled: Boolean(id) });
  return (
    <AttributePage
      title="Variant configuration"
      description="Simulate product-specific combinations, pricing, and inventory before assigning them to a product."
    >
      <Section title="Choose a category">
        {categories.isPending ? (
          <LoadingSkeleton label="Loading categories" />
        ) : categories.isError ? (
          <ErrorState
            message={categories.error.message}
            onRetry={() => void categories.refetch()}
          />
        ) : (
          <CategorySelect
            categories={categories.data}
            id={id}
            onChange={setId}
            label="Variant category"
          />
        )}
      </Section>
      {!id ? (
        <div className="surface">
          <EmptyState
            title="Select a category"
            description="Select a category to load its eligible variant attributes."
          />
        </div>
      ) : effective.isPending ? (
        <LoadingSkeleton label="Loading variant attributes" />
      ) : effective.isError ? (
        <ErrorState message={effective.error.message} onRetry={() => void effective.refetch()} />
      ) : (
        <VariantBuilder
          key={id}
          attributes={effective.data.filter((item) => item.flags.variant && item.values.length > 0)}
        />
      )}
    </AttributePage>
  );
}

const blankDraft: Omit<VariantDraft, 'sku'> = {
  barcode: '',
  regular: '',
  selling: '',
  stock: '',
  image: null,
  active: true,
};
const priceValid = (text: string) => !text || (Number.isFinite(Number(text)) && Number(text) >= 0);
const stockValid = (text: string) =>
  !text || (Number.isSafeInteger(Number(text)) && Number(text) >= 0);

function VariantBuilder({ attributes }: { attributes: EffectiveAttribute[] }) {
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [maximum, setMaximum] = useState('100');
  const [prefix, setPrefix] = useState('DEMO');
  const [generated, setGenerated] = useState<VariantCombination[]>([]);
  const [draft, setDraft] = useState<Record<string, Partial<VariantDraft>>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [generatedInput, setGeneratedInput] = useState('');
  const [error, setError] = useState('');
  const [bulk, setBulk] = useState({ regular: '', selling: '', stock: '' });
  const choices = attributes
    .filter(({ attribute }) => attribute.id in chosen)
    .map(({ attribute, values }) => ({
      attributeId: attribute.id,
      attributeName: attribute.name,
      attributeCode: attribute.code,
      values: values.filter(({ id }) => chosen[attribute.id].includes(id)),
    }));
  const count = combinationCount(choices);
  const limit = Number(maximum);
  const validLimit = Number.isSafeInteger(limit) && limit >= 1 && limit <= variantHardLimit;
  const signature = JSON.stringify({ choices, prefix, limit });
  const stale = generated.length > 0 && generatedInput !== signature;
  const included = generated.filter((row) => !excluded.has(row.key));
  const update = (key: string, change: Partial<VariantDraft>) =>
    setDraft((previous) => ({ ...previous, [key]: { ...previous[key], ...change } }));

  function generate() {
    setError('');
    try {
      setGenerated(
        generateCombinations(
          choices,
          limit,
          prefix
            .trim()
            .replace(/[^a-z0-9_-]/gi, '-')
            .toUpperCase(),
        ),
      );
      setGeneratedInput(signature);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to generate combinations.');
    }
  }

  function applyBulk() {
    if (!priceValid(bulk.regular) || !priceValid(bulk.selling) || !stockValid(bulk.stock)) {
      toast.error('Enter valid non-negative prices and whole-number stock.');
      return;
    }
    const edits = Object.fromEntries(
      Object.entries(bulk).filter(([, value]) => value !== ''),
    ) as Partial<VariantDraft>;
    if (!Object.keys(edits).length) {
      toast.error('Enter a bulk price or stock value.');
      return;
    }
    if (
      included.some((row) => {
        const next = { ...draft[row.key], ...edits };
        return next.regular && next.selling && Number(next.selling) > Number(next.regular);
      })
    ) {
      toast.error('Selling price cannot exceed regular price.');
      return;
    }
    setDraft((old) => {
      const next = { ...old };
      included.forEach((row) => {
        next[row.key] = { ...old[row.key], ...edits };
      });
      return next;
    });
    toast.success('Preview values applied to ' + included.length + ' variants');
  }

  if (!attributes.length)
    return (
      <div className="surface">
        <EmptyState
          title="No eligible variant attributes"
          description="Map active selectable attributes with variant eligibility and allowed values to this category."
        />
      </div>
    );

  return (
    <>
      <Section title="Build combinations">
        <div className="attribute-fields">
          <Field id="variant-prefix" label="Preview SKU prefix">
            <input
              id="variant-prefix"
              value={prefix}
              maxLength={40}
              onChange={(event) => setPrefix(event.target.value)}
            />
          </Field>
          <Field
            id="variant-limit"
            label="Maximum combinations"
            error={
              !validLimit ? 'Enter a whole number from 1 to ' + variantHardLimit + '.' : undefined
            }
          >
            <input
              id="variant-limit"
              type="number"
              min={1}
              max={variantHardLimit}
              value={maximum}
              onChange={(event) => setMaximum(event.target.value)}
            />
          </Field>
        </div>
        {attributes.map(({ attribute, values, source, inherited }) => {
          const selected = chosen[attribute.id];
          return (
            <div className="attribute-mapping-row" key={attribute.id}>
              <label className="attribute-check">
                <input
                  type="checkbox"
                  checked={selected !== undefined}
                  onChange={(event) => {
                    setChosen((old) => {
                      const next = { ...old };
                      if (event.target.checked) next[attribute.id] = values.map(({ id }) => id);
                      else delete next[attribute.id];
                      return next;
                    });
                  }}
                />{' '}
                <strong>{attribute.name}</strong>{' '}
                <span className="muted">
                  {inherited ? 'Inherited from ' + source.name : 'Direct'}
                </span>
              </label>
              {selected && (
                <div className="attribute-option-grid">
                  {values.map((value) => (
                    <label className="attribute-option" key={value.id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(value.id)}
                        onChange={(event) =>
                          setChosen((old) => ({
                            ...old,
                            [attribute.id]: event.target.checked
                              ? [...old[attribute.id], value.id]
                              : old[attribute.id].filter((id) => id !== value.id),
                          }))
                        }
                      />
                      {value.hex && (
                        <span className="attribute-swatch" style={{ backgroundColor: value.hex }}>
                          {value.image && <img src={value.image} alt="" />}
                        </span>
                      )}
                      {value.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div className="attribute-inline">
          <strong aria-live="polite">
            {Number.isFinite(count) ? count.toLocaleString('en-IN') : 'Too many'} possible
            combinations
          </strong>
          <Button onClick={generate} disabled={!count || !validLimit || count > limit}>
            <Layers3 /> {generated.length ? 'Regenerate combinations' : 'Generate combinations'}
          </Button>
        </div>
        {count > limit && validLimit ? (
          <p className="form-error" role="alert">
            This selection exceeds the limit of {limit} combinations.
          </p>
        ) : (
          count > 50 && (
            <p className="muted">
              This selection generates a large preview. Reduce the selected values if needed.
            </p>
          )
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </Section>
      {generated.length > 0 && (
        <Section title={'Variant preview (' + included.length + ' included)'}>
          <p className="muted">
            Preview values are temporary. Changes here do not create saved SKU, barcode, price, or
            inventory records.
          </p>
          {stale && (
            <p className="muted" role="status">
              Selections changed. Regenerate to update the preview.
            </p>
          )}
          <div className="attribute-fields attribute-bulk-values">
            {(
              [
                ['regular', 'Bulk regular price'],
                ['selling', 'Bulk selling price'],
                ['stock', 'Bulk stock quantity'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} id={'variant-bulk-' + key} label={label}>
                <input
                  id={'variant-bulk-' + key}
                  type="number"
                  min={0}
                  step={key === 'stock' ? 1 : 0.01}
                  value={bulk[key]}
                  onChange={(event) => setBulk((old) => ({ ...old, [key]: event.target.value }))}
                />
              </Field>
            ))}
            <div>
              <Button variant="outline" disabled={!included.length || stale} onClick={applyBulk}>
                Apply to included variants
              </Button>
            </div>
          </div>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Variant combinations table"
          >
            <table className="data-table variant-table">
              <thead>
                <tr>
                  {[
                    'Include',
                    'Variant combination',
                    'Generated SKU',
                    'Barcode',
                    'Regular price',
                    'Selling price',
                    'Stock quantity',
                    'Variant image',
                    'Status',
                  ].map((header) => (
                    <th key={header} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {generated.map((row) => {
                  const entry = { ...blankDraft, sku: row.sku, ...draft[row.key] };
                  const hide = excluded.has(row.key);
                  const sellingInvalid =
                    !priceValid(entry.selling) ||
                    Boolean(
                      entry.selling &&
                      entry.regular &&
                      Number(entry.selling) > Number(entry.regular),
                    );
                  return (
                    <tr key={row.key} className={hide ? 'variant-excluded' : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={'Include ' + row.label}
                          checked={!hide}
                          onChange={(event) =>
                            setExcluded((old) => {
                              const next = new Set(old);
                              if (event.target.checked) next.delete(row.key);
                              else next.add(row.key);
                              return next;
                            })
                          }
                        />
                      </td>
                      <td>
                        <strong>{row.label}</strong>
                      </td>
                      {(
                        [
                          ['sku', 'SKU', 'text'],
                          ['barcode', 'Barcode', 'text'],
                          ['regular', 'Regular price', 'number'],
                          ['selling', 'Selling price', 'number'],
                          ['stock', 'Stock quantity', 'number'],
                        ] as const
                      ).map(([field, label, type]) => (
                        <td key={field}>
                          <input
                            aria-label={label + ' for ' + row.label}
                            type={type}
                            min={type === 'number' ? 0 : undefined}
                            step={field === 'stock' ? 1 : 0.01}
                            disabled={hide}
                            value={entry[field]}
                            aria-invalid={
                              field === 'selling'
                                ? sellingInvalid
                                : field === 'regular'
                                  ? !priceValid(entry.regular)
                                  : field === 'stock'
                                    ? !stockValid(entry.stock)
                                    : undefined
                            }
                            onChange={(event) => update(row.key, { [field]: event.target.value })}
                          />
                          {field === 'selling' && sellingInvalid && (
                            <small role="alert">
                              Enter a valid selling price at or below regular price.
                            </small>
                          )}
                        </td>
                      ))}
                      <td>
                        <div className="attribute-inline">
                          {entry.image ? (
                            <>
                              <img
                                className="variant-image"
                                src={entry.image}
                                alt="Variant preview"
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={hide}
                                aria-label={'Remove image for ' + row.label}
                                onClick={() => update(row.key, { image: null })}
                              >
                                Remove
                              </Button>
                            </>
                          ) : (
                            <label className="variant-upload">
                              <ImagePlus aria-hidden="true" /> <span>Upload</span>
                              <input
                                type="file"
                                disabled={hide}
                                accept={imageUploadTypes.join(',')}
                                aria-label={'Image for ' + row.label}
                                onChange={async (event) => {
                                  const file = event.currentTarget.files?.[0];
                                  if (!file) return;
                                  try {
                                    update(row.key, { image: await prepareImageUpload(file, 320) });
                                  } catch (error) {
                                    toast.error(
                                      error instanceof Error
                                        ? error.message
                                        : 'Image could not be prepared.',
                                    );
                                  }
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </td>
                      <td>
                        {hide ? (
                          <StatusBadge status="Excluded" />
                        ) : (
                          <FilterDropdown
                            aria-label={'Status for ' + row.label}
                            value={entry.active ? 'active' : 'inactive'}
                            onChange={(event) =>
                              update(row.key, { active: event.target.value === 'active' })
                            }
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </FilterDropdown>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </>
  );
}
