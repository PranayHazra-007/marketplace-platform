import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ImagePlus, Plus, Save, Trash2, WandSparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { sellerOptions } from '@/mocks/data/sellers';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { categoryService } from '@/modules/admin/categories/services/categories';
import { brandService } from '@/modules/admin/brands/services/brands';
import { attributeService } from '@/modules/admin/attributes/services/attributes';
import {
  generateCombinations,
  isChoice,
  validateProductField,
} from '@/modules/admin/attributes/utils/domain';
import type {
  EffectiveAttribute,
  ProductFieldValue as AttributeFieldValue,
  VariantChoice,
} from '@/modules/admin/attributes/types';
import { DynamicField } from '@/modules/admin/attributes/components/attributes/DynamicField';
import { prepareImageUpload } from '@/lib/image-upload';
import { ProductImage } from '../components/ProductImage';
import { persistProductImage } from '../utils/product-media';
import type { ProductInput } from '../types';
import {
  maxProductImageBytes,
  maxProductImages,
  maxVariantCombinations,
  productsPath,
} from '../constants';
import { productQueries, useSaveProduct } from '../hooks/use-products';
import { blankProduct, inr, makeProductSlug } from '../utils/products';
import { productSchema } from '../schemas';
import '../products.css';

const money = (value: string) => Math.round((Number(value) || 0) * 100);
const fieldPath = (value: string) => value as FieldPath<ProductInput>;
function firstError(value: unknown, path = ''): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  if ('message' in value && typeof value.message === 'string')
    return (path ? path + ': ' : '') + value.message;
  for (const [key, item] of Object.entries(value)) {
    const message = firstError(item, path ? path + '.' + key : key);
    if (message) return message;
  }
  return undefined;
}
function ProductEditor({ initial, id }: { initial: ProductInput; id?: string }) {
  const navigate = useNavigate();
  const save = useSaveProduct();
  const [tagText, setTagText] = useState('');
  const [variantError, setVariantError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [combinationLimit, setCombinationLimit] = useState(maxVariantCombinations);
  const [selectedSkuIndexes, setSelectedSkuIndexes] = useState<number[]>([]);
  const [bulkSelling, setBulkSelling] = useState('');
  const [bulkMrp, setBulkMrp] = useState('');
  const [bulkThreshold, setBulkThreshold] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [bulkImage, setBulkImage] = useState('');
  const [variantValues, setVariantValues] = useState<Record<string, string[]>>({});
  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: initial,
  });
  const {
    fields: skus,
    replace: replaceSkus,
    append: appendSku,
    remove: removeSku,
  } = useFieldArray({ control: form.control, name: 'skus' });
  const name = useWatch({ control: form.control, name: 'name' });
  const categoryId = useWatch({ control: form.control, name: 'categoryId' });
  const type = useWatch({ control: form.control, name: 'type' });
  const allCategories = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: ({ signal }) => categoryService.tree(signal),
  });
  const allBrands = useQuery({
    queryKey: ['admin', 'brands', 'product-select'],
    queryFn: ({ signal }) =>
      brandService.list(
        {
          search: '',
          status: 'active',
          category: '',
          country: '',
          featured: 'all',
          sort: 'name',
          direction: 'asc',
          page: 1,
          pageSize: 100,
        },
        signal,
      ),
  });
  const effective = useQuery({
    queryKey: ['admin', 'attributes', 'effective', categoryId],
    queryFn: ({ signal }) => attributeService.effective(categoryId, signal),
    enabled: Boolean(categoryId),
  });
  const category = allCategories.data?.find((item) => item.id === categoryId);
  const eligibleBrands = useMemo(
    () => allBrands.data?.items.filter((brand) => brand.categoryIds.includes(categoryId)) ?? [],
    [allBrands.data?.items, categoryId],
  );
  const items = useMemo(() => effective.data ?? [], [effective.data]);
  const variantChoices = useMemo<VariantChoice[]>(
    () =>
      items
        .filter(
          (item) =>
            item.attribute.variant && item.attribute.active && isChoice(item.attribute.inputType),
        )
        .map((item) => ({
          attributeId: item.attribute.id,
          attributeName: item.attribute.name,
          attributeCode: item.attribute.code,
          values: item.values
            .filter(
              (v) => v.active && (!item.valueRestriction || item.valueRestriction.includes(v.id)),
            )
            .map(({ id, label, code }) => ({ id, label, code })),
        })),
    [items],
  );
  useEffect(() => {
    if (name && !id && !form.getValues('slug')) form.setValue('slug', makeProductSlug(name));
  }, [name, id, form]);
  useEffect(() => {
    if (
      categoryId &&
      form.getValues('brandId') &&
      !eligibleBrands.some((brand) => brand.id === form.getValues('brandId'))
    ) {
      form.setValue('brandId', null);
      toast.info('The previous brand is not associated with this category and was cleared.');
    }
  }, [categoryId, eligibleBrands, form]);
  const selectedVariantIds = useWatch({ control: form.control, name: 'variantAttributeIds' }) ?? [];
  const selectedChoices = variantChoices
    .filter((item) => selectedVariantIds.includes(item.attributeId))
    .map((item) => ({
      ...item,
      values: item.values.filter((value) =>
        (variantValues[item.attributeId] ?? item.values.map((v) => v.id)).includes(value.id),
      ),
    }));
  function generate() {
    try {
      const combinations = generateCombinations(
        selectedChoices,
        combinationLimit,
        form.getValues('code') || 'DEMO',
      );
      const current = form.getValues('skus');
      const next = combinations.map((combination) => {
        const existing = current.find(
          (sku) =>
            JSON.stringify(Object.entries(sku.combination).sort()) ===
            JSON.stringify(
              Object.entries(
                Object.fromEntries(
                  combination.key
                    .slice(1)
                    .split('|')
                    .map((part) => {
                      const [attribute, value] = part.split(':');
                      return [decodeURIComponent(attribute), decodeURIComponent(value)];
                    }),
                ),
              ).sort(),
            ),
        );
        return existing
          ? {
              ...existing,
              combination: Object.fromEntries(
                combination.key
                  .slice(1)
                  .split('|')
                  .map((part) => {
                    const [attribute, value] = part.split(':');
                    return [decodeURIComponent(attribute), decodeURIComponent(value)];
                  }),
              ),
            }
          : {
              ...blankProduct().skus[0],
              code: combination.sku,
              combination: Object.fromEntries(
                combination.key
                  .slice(1)
                  .split('|')
                  .map((part) => {
                    const [attribute, value] = part.split(':');
                    return [decodeURIComponent(attribute), decodeURIComponent(value)];
                  }),
              ),
            };
      });
      replaceSkus(next);
      setSelectedSkuIndexes([]);
      setVariantError('');
      toast.success(combinations.length + ' variant combinations ready');
    } catch (error) {
      setVariantError(error instanceof Error ? error.message : 'Unable to generate combinations.');
    }
  }
  async function onSubmit(values: ProductInput) {
    if (category && !category.storefrontVisible && !id) {
      toast.error('Choose an active category path for a new product.');
      return;
    }
    for (const item of items) {
      const value = values.attributeValues[item.attribute.id] ?? '';
      const error = validateProductField(
        item.attribute,
        value as AttributeFieldValue,
        item.flags.required,
        item.values.filter(
          (option) => !item.valueRestriction || item.valueRestriction.includes(option.id),
        ),
      );
      if (error) {
        toast.error(item.attribute.name + ': ' + error);
        return;
      }
    }
    try {
      const saved = await save.mutateAsync({ input: values, id });
      navigate(productsPath + '/' + saved.id);
    } catch {
      /* toast is emitted by mutation */
    }
  }
  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const next = [...form.getValues('media')];
    try {
      for (const file of Array.from(files)) {
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > maxProductImageBytes
        ) {
          toast.error(file.name + ' must be JPG, PNG, or WebP under 5 MB.');
          continue;
        }
        if (next.length >= maxProductImages) {
          toast.error('Maximum ' + maxProductImages + ' images allowed.');
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 120));
        const src = await persistProductImage(await prepareImageUpload(file, 1200));
        next.push({
          id: crypto.randomUUID(),
          src,
          alt: file.name.replace(/\.[^.]+$/, ''),
          order: next.length,
        });
      }
      form.setValue('media', next, { shouldDirty: true });
    } catch {
      toast.error('Image processing failed. Choose a smaller supported image.');
    } finally {
      setUploading(false);
    }
  }
  async function replaceFile(index: number, file?: File) {
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > maxProductImageBytes
    ) {
      toast.error(file.name + ' must be JPG, PNG, or WebP under 5 MB.');
      return;
    }
    setUploading(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      const media = [...form.getValues('media')];
      media[index] = {
        ...media[index],
        src: await persistProductImage(await prepareImageUpload(file, 1200)),
        alt: file.name.replace(/\.[^.]+$/, ''),
      };
      form.setValue('media', media, { shouldDirty: true });
    } catch {
      toast.error('Image processing failed. Choose a smaller supported image.');
    } finally {
      setUploading(false);
    }
  }
  const priceWatch = useWatch({ control: form.control, name: 'skus.0' });
  const watchedSkus = useWatch({ control: form.control, name: 'skus' }) ?? [];
  const combinationCount = selectedChoices.reduce(
    (total, choice) => total * choice.values.length,
    selectedChoices.length ? 1 : 0,
  );
  function applyVariantBulk(values: {
    mrpMinor?: number;
    sellingMinor?: number;
    lowStockThreshold?: number;
    openingStock?: number;
    image?: string | null;
    active?: boolean;
  }) {
    selectedSkuIndexes.forEach((index) => {
      if (values.mrpMinor !== undefined)
        form.setValue(fieldPath('skus.' + index + '.mrpMinor'), values.mrpMinor, {
          shouldDirty: true,
        });
      if (values.sellingMinor !== undefined)
        form.setValue(fieldPath('skus.' + index + '.sellingMinor'), values.sellingMinor, {
          shouldDirty: true,
        });
      if (values.lowStockThreshold !== undefined)
        form.setValue(fieldPath('skus.' + index + '.lowStockThreshold'), values.lowStockThreshold, {
          shouldDirty: true,
        });
      if (values.openingStock !== undefined)
        form.setValue(fieldPath('skus.' + index + '.openingStock'), values.openingStock, {
          shouldDirty: true,
        });
      if (values.image !== undefined)
        form.setValue(fieldPath('skus.' + index + '.image'), values.image, { shouldDirty: true });
      if (values.active !== undefined)
        form.setValue(fieldPath('skus.' + index + '.active'), values.active, { shouldDirty: true });
    });
  }
  const discount = priceWatch?.mrpMinor
    ? Math.max(0, Number(priceWatch.mrpMinor) - Number(priceWatch.sellingMinor))
    : 0;
  const discountPct = priceWatch?.mrpMinor ? (discount / Number(priceWatch.mrpMinor)) * 100 : 0;
  return (
    <div className="product-page">
      <PageHeader
        title={id ? 'Edit product' : 'Add product'}
        description="Configure catalog information, purchasable SKUs, and publication readiness."
      >
        <Button variant="outline" asChild>
          <Link to={productsPath}>
            <ArrowLeft /> Products
          </Link>
        </Button>
      </PageHeader>
      <form
        className="product-form"
        onSubmit={form.handleSubmit(onSubmit, (errors) =>
          toast.error(firstError(errors) ?? 'Check the highlighted product fields.'),
        )}
      >
        <fieldset>
          <legend>1. Basic information</legend>
          <div className="product-form-grid">
            <label>
              Product name *<input {...form.register('name')} />
              {form.formState.errors.name && (
                <small role="alert">{form.formState.errors.name.message}</small>
              )}
            </label>
            <label>
              Product code *<input {...form.register('code')} />
            </label>
            <label>
              URL slug *<input {...form.register('slug')} />
            </label>
            <label>
              Product type
              <select {...form.register('type')}>
                <option value="simple">Simple product</option>
                <option value="variable">Variable product</option>
              </select>
            </label>
            <label>
              Seller
              <select {...form.register('sellerId')}>
                <option value="">Platform-owned product</option>
                {sellerOptions().filter((seller) => seller.active || seller.id === initial.sellerId).map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.store} — {seller.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="full">
              Short description
              <input maxLength={240} {...form.register('shortDescription')} />
            </label>
            <label className="full">
              Full description
              <textarea {...form.register('description')} />
            </label>
            <label>
              Tags (comma separated)
              <input
                value={tagText || form.getValues('tags').join(', ')}
                onChange={(event) => {
                  setTagText(event.target.value);
                  form.setValue(
                    'tags',
                    event.target.value
                      .split(',')
                      .map((tag) => tag.trim())
                      .filter(Boolean),
                  );
                }}
                placeholder="cotton, everyday"
              />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>2. Category and brand</legend>
          <div className="product-form-grid">
            <label>
              Category *
              <select {...form.register('categoryId')}>
                <option value="">Select category</option>
                {allCategories.data
                  ?.filter((item) => item.active && item.storefrontVisible)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.path.map((part) => part.name).join(' / ')}
                    </option>
                  ))}
              </select>
              {category && (
                <small>Full path: {category.path.map((part) => part.name).join(' / ')}</small>
              )}
            </label>
            <label>
              Brand
              <select {...form.register('brandId')} disabled={!categoryId}>
                <option value="">Unbranded</option>
                {eligibleBrands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {effective.isPending && <LoadingSkeleton label="Loading category attributes" />}
          {effective.isError && (
            <ErrorState
              message={effective.error.message}
              onRetry={() => void effective.refetch()}
            />
          )}
        </fieldset>
        <fieldset>
          <legend>3. Product media</legend>
          <label
            className="product-upload"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void addFiles(event.dataTransfer.files);
            }}
          >
            <ImagePlus />{' '}
            {uploading ? 'Preparing image previews…' : 'Drop images here or choose files'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              hidden
              onChange={(event) => {
                void addFiles(event.target.files);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <div className="product-media-grid">
            {form.watch('media').map((media, index) => (
              <div className="product-media-item" key={media.id}>
                <ProductImage src={media.src} alt={media.alt} />
                <input
                  aria-label="Image alt text"
                  value={media.alt}
                  onChange={(event) =>
                    form.setValue(fieldPath('media.' + index + '.alt'), event.target.value, {
                      shouldDirty: true,
                    })
                  }
                />
                <div>
                  <input
                    id={'replace-product-image-' + media.id}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(event) => {
                      void replaceFile(index, event.target.files?.[0]);
                      event.currentTarget.value = '';
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploading}
                    onClick={() =>
                      document.getElementById('replace-product-image-' + media.id)?.click()
                    }
                  >
                    Replace
                  </Button>{' '}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const list = [...form.getValues('media')];
                      const [item] = list.splice(index, 1);
                      list.unshift(item);
                      list.forEach((entry, order) => (entry.order = order));
                      form.setValue('media', list, { shouldDirty: true });
                    }}
                  >
                    Feature
                  </Button>{' '}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0}
                    onClick={() => {
                      const list = [...form.getValues('media')];
                      [list[index - 1], list[index]] = [list[index], list[index - 1]];
                      list.forEach((entry, order) => (entry.order = order));
                      form.setValue('media', list, { shouldDirty: true });
                    }}
                  >
                    Move earlier
                  </Button>{' '}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === form.getValues('media').length - 1}
                    onClick={() => {
                      const list = [...form.getValues('media')];
                      [list[index], list[index + 1]] = [list[index + 1], list[index]];
                      list.forEach((entry, order) => (entry.order = order));
                      form.setValue('media', list, { shouldDirty: true });
                    }}
                  >
                    Move later
                  </Button>{' '}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      form.setValue(
                        'media',
                        form.getValues('media').filter((_, i) => i !== index),
                        { shouldDirty: true },
                      )
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <label>
            Optional product video URL
            <input {...form.register('videoUrl')} placeholder="https://..." />
          </label>
        </fieldset>
        <fieldset>
          <legend>4. Dynamic specifications</legend>
          {!categoryId ? (
            <p>Choose a category to load its effective inherited and direct attributes.</p>
          ) : !items.length ? (
            <p>No effective attributes configured for this category.</p>
          ) : (
            <div className="product-form-grid">
              {items.map((item: EffectiveAttribute) => (
                <Controller
                  key={item.attribute.id}
                  control={form.control}
                  name={fieldPath('attributeValues.' + item.attribute.id)}
                  defaultValue={''}
                  render={({ field }) => (
                    <div>
                      <label>
                        {item.attribute.name}
                        {item.flags.required ? ' *' : ''}
                        {item.inherited && <small>Inherited from {item.source.name}</small>}
                      </label>
                      <DynamicField
                        attribute={item.attribute}
                        values={item.values.filter(
                          (value) =>
                            value.active &&
                            (!item.valueRestriction || item.valueRestriction.includes(value.id)),
                        )}
                        value={(field.value ?? '') as AttributeFieldValue}
                        required={item.flags.required}
                        onChange={(value) => field.onChange(value)}
                      />
                    </div>
                  )}
                />
              ))}
            </div>
          )}
        </fieldset>
        <fieldset>
          <legend>5. Variants and SKUs</legend>
          {type === 'variable' ? (
            <>
              <p>
                Select eligible category attributes and their allowed values. Maximum{' '}
                <input
                  aria-label="Maximum variant combinations"
                  className="product-number-inline"
                  type="number"
                  min="1"
                  max="500"
                  value={combinationLimit}
                  onChange={(event) =>
                    setCombinationLimit(Math.min(500, Math.max(1, Number(event.target.value) || 1)))
                  }
                />{' '}
                combinations.
              </p>
              {variantChoices.map((choice) => (
                <div key={choice.attributeId}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedVariantIds.includes(choice.attributeId)}
                      onChange={(event) =>
                        form.setValue(
                          'variantAttributeIds',
                          event.target.checked
                            ? [...selectedVariantIds, choice.attributeId]
                            : selectedVariantIds.filter((id) => id !== choice.attributeId),
                          { shouldDirty: true },
                        )
                      }
                    />{' '}
                    {choice.attributeName}
                  </label>
                  <div className="product-filter-row">
                    {choice.values.map((value) => (
                      <label key={value.id}>
                        <input
                          type="checkbox"
                          checked={(
                            variantValues[choice.attributeId] ?? choice.values.map((v) => v.id)
                          ).includes(value.id)}
                          onChange={(event) =>
                            setVariantValues((old) => ({
                              ...old,
                              [choice.attributeId]: event.target.checked
                                ? [
                                    ...(old[choice.attributeId] ?? choice.values.map((v) => v.id)),
                                    value.id,
                                  ]
                                : (
                                    old[choice.attributeId] ?? choice.values.map((v) => v.id)
                                  ).filter((id) => id !== value.id),
                            }))
                          }
                        />{' '}
                        {value.label}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              {combinationCount > combinationLimit && (
                <p role="alert">
                  This selection creates {combinationCount} combinations, over the configured limit.
                </p>
              )}
              {combinationCount > Math.min(50, combinationLimit) && (
                <p role="status">
                  Large selection: review the {combinationCount} combinations before generating.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={combinationCount > combinationLimit}
                onClick={generate}
              >
                <WandSparkles /> Generate combinations ({combinationCount})
              </Button>
              {variantError && <p role="alert">{variantError}</p>}
            </>
          ) : (
            <p>Simple products use one purchasable SKU.</p>
          )}
          {selectedSkuIndexes.length > 0 && (
            <div className="product-toolbar" aria-label="Variant bulk actions">
              <strong>{selectedSkuIndexes.length} variants selected</strong>
              <label>
                Selling price INR
                <input
                  aria-label="Bulk selling price INR"
                  type="number"
                  min="0"
                  step="0.01"
                  value={bulkSelling}
                  onChange={(event) => setBulkSelling(event.target.value)}
                />
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!bulkSelling}
                onClick={() => applyVariantBulk({ sellingMinor: money(bulkSelling) })}
              >
                Apply price
              </Button>
              <label>
                MRP INR
                <input
                  aria-label="Bulk MRP INR"
                  type="number"
                  min="0"
                  step="0.01"
                  value={bulkMrp}
                  onChange={(event) => setBulkMrp(event.target.value)}
                />
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!bulkMrp}
                onClick={() => applyVariantBulk({ mrpMinor: money(bulkMrp) })}
              >
                Apply MRP
              </Button>
              <label>
                Low stock threshold
                <input
                  aria-label="Bulk low stock threshold"
                  type="number"
                  min="0"
                  value={bulkThreshold}
                  onChange={(event) => setBulkThreshold(event.target.value)}
                />
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!bulkThreshold}
                onClick={() => applyVariantBulk({ lowStockThreshold: Number(bulkThreshold) })}
              >
                Apply threshold
              </Button>
              {!id && (
                <>
                  <label>
                    Opening stock
                    <input
                      aria-label="Bulk opening stock"
                      type="number"
                      min="0"
                      value={bulkStock}
                      onChange={(event) => setBulkStock(event.target.value)}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!bulkStock}
                    onClick={() => applyVariantBulk({ openingStock: Number(bulkStock) })}
                  >
                    Apply stock
                  </Button>
                </>
              )}
              <label>
                Variant image
                <select
                  aria-label="Bulk variant image"
                  value={bulkImage}
                  onChange={(event) => setBulkImage(event.target.value)}
                >
                  <option value="">No image</option>
                  {form.watch('media').map((media) => (
                    <option key={media.id} value={media.src}>
                      {media.alt || 'Product image'}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyVariantBulk({ image: bulkImage || null })}
              >
                Apply image
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyVariantBulk({ active: true })}
              >
                Activate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyVariantBulk({ active: false })}
              >
                Deactivate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const prefix = (form.getValues('code').trim() || 'DEMO').toUpperCase();
                  selectedSkuIndexes.forEach((index) =>
                    form.setValue(
                      fieldPath('skus.' + index + '.code'),
                      prefix.slice(0, 58) + '-V' + (index + 1),
                      { shouldDirty: true },
                    ),
                  );
                }}
              >
                Suggest SKU codes
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSelectedSkuIndexes([])}
              >
                Clear selection
              </Button>
            </div>
          )}
          <div className="product-table-wrap">
            <table className="product-variant-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Variant / SKU</th>
                  <th>Barcode</th>
                  <th>Variant image</th>
                  <th>Cost (₹)</th>
                  <th>MRP (₹)</th>
                  <th>Selling (₹)</th>
                  <th>Opening stock</th>
                  <th>Low stock at</th>
                  <th>Inventory</th>
                  <th>Backorder</th>
                  <th>Weight g</th>
                  <th>Dimensions mm</th>
                  <th>Active</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {skus.map((sku, index) => (
                  <tr key={sku.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={'Select variant ' + sku.code}
                        checked={selectedSkuIndexes.includes(index)}
                        onChange={(event) =>
                          setSelectedSkuIndexes((current) =>
                            event.target.checked
                              ? [...new Set([...current, index])]
                              : current.filter((value) => value !== index),
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label="SKU code"
                        {...form.register(fieldPath('skus.' + index + '.code'))}
                      />
                      <small>
                        {Object.entries(
                          form.watch(fieldPath('skus.' + index + '.combination')) ?? {},
                        )
                          .map(([attributeId, valueId]) => {
                            const attr = items.find((entry) => entry.attribute.id === attributeId);
                            return (
                              attr?.attribute.name +
                              ': ' +
                              attr?.values.find((value) => value.id === valueId)?.label
                            );
                          })
                          .join(' / ')}
                      </small>
                    </td>
                    <td>
                      <input {...form.register(fieldPath('skus.' + index + '.barcode'))} />
                    </td>
                    <td>
                      <select
                        aria-label="Variant image"
                        value={String(form.watch(fieldPath('skus.' + index + '.image')) ?? '')}
                        onChange={(event) =>
                          form.setValue(
                            fieldPath('skus.' + index + '.image'),
                            event.target.value || null,
                            { shouldDirty: true },
                          )
                        }
                      >
                        <option value="">No image</option>
                        {form.watch('media').map((media) => (
                          <option key={media.id} value={media.src}>
                            {media.alt || 'Product image'}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label="Cost price (₹)"
                        type="number"
                        min="0"
                        step="0.01"
                        value={
                          form.watch(fieldPath('skus.' + index + '.costMinor')) === null
                            ? ''
                            : (Number(form.watch(fieldPath('skus.' + index + '.costMinor'))) || 0) /
                              100
                        }
                        onChange={(event) =>
                          form.setValue(
                            fieldPath('skus.' + index + '.costMinor'),
                            event.target.value === '' ? null : money(event.target.value),
                            { shouldDirty: true },
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label="MRP INR"
                        type="number"
                        min="0"
                        step="0.01"
                        value={
                          (Number(form.watch(fieldPath('skus.' + index + '.mrpMinor'))) || 0) / 100
                        }
                        onChange={(event) =>
                          form.setValue(
                            fieldPath('skus.' + index + '.mrpMinor'),
                            money(event.target.value),
                            {
                              shouldDirty: true,
                            },
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Selling price INR"
                        type="number"
                        min="0"
                        step="0.01"
                        value={
                          (Number(form.watch(fieldPath('skus.' + index + '.sellingMinor'))) || 0) /
                          100
                        }
                        onChange={(event) =>
                          form.setValue(
                            fieldPath('skus.' + index + '.sellingMinor'),
                            money(event.target.value),
                            {
                              shouldDirty: true,
                            },
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Opening stock"
                        type="number"
                        min="0"
                        disabled={Boolean(id)}
                        {...form.register(fieldPath('skus.' + index + '.openingStock'), {
                          valueAsNumber: true,
                        })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Low stock threshold"
                        type="number"
                        min="0"
                        {...form.register(fieldPath('skus.' + index + '.lowStockThreshold'), {
                          valueAsNumber: true,
                        })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Track inventory"
                        type="checkbox"
                        {...form.register(fieldPath('skus.' + index + '.trackInventory'))}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Allow backorder"
                        type="checkbox"
                        {...form.register(fieldPath('skus.' + index + '.backorder'))}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Weight in grams"
                        type="number"
                        min="0"
                        value={String(
                          form.watch(fieldPath('skus.' + index + '.weightGrams')) ?? '',
                        )}
                        onChange={(event) =>
                          form.setValue(
                            fieldPath('skus.' + index + '.weightGrams'),
                            event.target.value === '' ? null : Number(event.target.value),
                            { shouldDirty: true },
                          )
                        }
                      />
                    </td>
                    <td>
                      <div className="product-dimension-inputs">
                        {(['length', 'width', 'height'] as const).map((dimension) => (
                          <input
                            key={dimension}
                            aria-label={'Variant ' + dimension + ' in millimeters'}
                            type="number"
                            min="0"
                            placeholder={dimension[0].toUpperCase()}
                            value={String(watchedSkus[index]?.dimensionsMm?.[dimension] ?? '')}
                            onChange={(event) => {
                              const previous = form.getValues().skus[index]?.dimensionsMm ?? {
                                length: 0,
                                width: 0,
                                height: 0,
                              };
                              const next = {
                                ...previous,
                                [dimension]:
                                  event.target.value === '' ? 0 : Number(event.target.value),
                              };
                              form.setValue(
                                fieldPath('skus.' + index + '.dimensionsMm'),
                                Object.values(next).every((part) => part === 0) ? null : next,
                                { shouldDirty: true },
                              );
                            }}
                          />
                        ))}
                      </div>
                    </td>
                    <td>
                      <input
                        aria-label="SKU active"
                        type="checkbox"
                        {...form.register(fieldPath('skus.' + index + '.active'))}
                      />
                    </td>
                    <td>
                      {type === 'variable' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => removeSku(index)}
                          aria-label="Remove variant"
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {priceWatch && (
            <p>
              Discount: {inr(discount)} ({discountPct.toFixed(2)}%)
            </p>
          )}
          {type === 'simple' && !skus.length && (
            <Button
              type="button"
              variant="outline"
              onClick={() => appendSku(blankProduct().skus[0])}
            >
              <Plus /> Add SKU
            </Button>
          )}
        </fieldset>
        <fieldset>
          <legend>6. Shipping and policies</legend>
          <div className="product-form-grid">
            <label>
              <input type="checkbox" {...form.register('physical')} /> Physical product
            </label>
            <label>
              Product weight (grams)
              <input
                aria-label="Product weight in grams"
                type="number"
                min="0"
                value={String(form.watch('weightGrams') ?? '')}
                onChange={(event) =>
                  form.setValue(
                    'weightGrams',
                    event.target.value === '' ? null : Number(event.target.value),
                    {
                      shouldDirty: true,
                    },
                  )
                }
              />
            </label>
            {(['length', 'width', 'height'] as const).map((dimension) => (
              <label key={dimension}>
                Package {dimension} (mm)
                <input
                  aria-label={'Package ' + dimension + ' in millimeters'}
                  type="number"
                  min="0"
                  value={String(form.watch('dimensionsMm')?.[dimension] ?? '')}
                  onChange={(event) => {
                    const value = event.target.value;
                    const previous = form.getValues('dimensionsMm') ?? {
                      length: 0,
                      width: 0,
                      height: 0,
                    };
                    const next = { ...previous, [dimension]: value === '' ? 0 : Number(value) };
                    form.setValue(
                      'dimensionsMm',
                      value === '' && Object.values(next).every((part) => part === 0) ? null : next,
                      { shouldDirty: true },
                    );
                  }}
                />
              </label>
            ))}
            <label>
              <input type="checkbox" {...form.register('fragile')} /> Fragile
            </label>
            <label>
              Shipping class
              <input {...form.register('shippingClass')} />
            </label>
            <label>
              Handling days
              <input
                type="number"
                min="0"
                {...form.register('handlingDays', { valueAsNumber: true })}
              />
            </label>
            <label>
              <input type="checkbox" {...form.register('freeShipping')} /> Free shipping eligible
            </label>
            <label>
              <input type="checkbox" {...form.register('returnEligible')} /> Return eligible
            </label>
            <label>
              Return window days
              <input
                type="number"
                min="0"
                {...form.register('returnDays', { valueAsNumber: true })}
              />
            </label>
            <label>
              <input type="checkbox" {...form.register('replacementEligible')} /> Replacement
              eligible
            </label>
            <label>
              Replacement window days
              <input
                type="number"
                min="0"
                {...form.register('replacementDays', { valueAsNumber: true })}
              />
            </label>
            <label>
              <input type="checkbox" {...form.register('refundEligible')} /> Refund eligible
            </label>
            <label>
              <input type="checkbox" {...form.register('cancellationEligible')} /> Cancellation
              eligible
            </label>
            <label>
              Warranty type
              <input {...form.register('warrantyType')} placeholder="Manufacturer or seller" />
            </label>
            <label>
              Warranty duration
              <input {...form.register('warrantyDuration')} placeholder="12 months" />
            </label>
            <label>
              Warranty
              <input {...form.register('warranty')} />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>7. SEO and visibility</legend>
          <div className="product-form-grid">
            <label>
              Meta title
              <input maxLength={70} {...form.register('metaTitle')} />
            </label>
            <label>
              SEO slug
              <input {...form.register('seoSlug')} />
            </label>
            <label className="full">
              Meta description
              <textarea maxLength={180} {...form.register('metaDescription')} />
            </label>
            <label>
              Tax classification
              <select {...form.register('taxClass')}>
                <option value="standard">Standard (demo)</option>
                <option value="reduced">Reduced (demo)</option>
                <option value="exempt">Exempt (demo)</option>
              </select>
            </label>
            <label>
              HSN / SAC
              <input {...form.register('hsn')} />
            </label>
            <label>
              <input type="checkbox" {...form.register('taxInclusive')} /> Price includes demo tax
            </label>
            <label>
              <input type="checkbox" {...form.register('featured')} /> Featured product
            </label>
            <label>
              Visibility
              <select {...form.register('visibility')}>
                <option value="public">Public when published</option>
                <option value="hidden">Hidden</option>
                <option value="scheduled">Scheduled (mock only)</option>
              </select>
            </label>
            <label>
              Scheduled publication
              <input type="datetime-local" {...form.register('scheduledAt')} />
            </label>
            <p>
              Workflow status is managed through the review and publication actions after saving.
              Current: {initial.approval} · {initial.publication}
            </p>
          </div>
          <p>
            Search preview: {form.watch('metaTitle') || name || 'Product title'} ·{' '}
            {inr(Number(form.watch('skus.0.sellingMinor')) || 0)}
          </p>
        </fieldset>
        {form.formState.errors.root && <p role="alert">{form.formState.errors.root.message}</p>}
        <div className="product-actions-bar">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!form.formState.isDirty || window.confirm('Discard unsaved product changes?'))
                navigate(productsPath);
            }}
          >
            <ArrowLeft /> Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (window.confirm('Reset the form to its original values?')) form.reset(initial);
            }}
          >
            Reset
          </Button>
          <Button type="submit" disabled={save.isPending}>
            <Save /> {save.isPending ? 'Saving…' : id ? 'Save changes' : 'Save product'}
          </Button>
        </div>
      </form>
    </div>
  );
}
export default function ProductEditorPage() {
  const { id } = useParams();
  const detail = useQuery({ ...productQueries.detail(id ?? ''), enabled: Boolean(id) });
  if (id && detail.isPending) return <LoadingSkeleton label="Loading product editor" />;
  if (id && detail.isError)
    return <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />;
  const initial = detail.data
    ? {
        ...detail.data.product,
        skus: detail.data.product.skus.map((sku) => ({ ...sku, skuId: sku.id, openingStock: 0 })),
      }
    : blankProduct();
  return <ProductEditor key={id ?? 'create'} initial={initial} id={id} />;
}
