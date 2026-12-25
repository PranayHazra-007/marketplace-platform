import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useBlocker, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { makeSlug } from '@/lib/slug';
import type { Category } from '@/modules/admin/categories/types';
import { ApiError } from '@/services/api/client';
import { brandsPath } from '../constants';
import { useSaveBrand } from '../hooks/use-brands';
import { brandSchema } from '../schemas/brand';
import type { Brand, BrandInput } from '../types';
import { brandFields, initialBrand } from '../utils/brands';
import { BrandCategoryPicker } from './BrandCategoryPicker';
import { BrandMediaField } from './BrandMediaField';

const textFields = [
  ['name', 'Brand name', 100],
  ['slug', 'Brand slug', 120],
  ['code', 'Brand code', 40],
  ['country', 'Country of origin', 100],
  ['website', 'Website URL', 500],
  ['description', 'Description', 1500],
] as const;

export function BrandForm({ brand, categories }: { brand?: Brand; categories: Category[] }) {
  const navigate = useNavigate();
  const save = useSaveBrand();
  const [busyMedia, setBusyMedia] = useState({ logo: false, banner: false });
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState('');
  const manualSlug = useRef(Boolean(brand));
  const saved = useRef(false);
  const preparing = busyMedia.logo || busyMedia.banner;
  const form = useForm<BrandInput>({
    resolver: zodResolver(brandSchema),
    defaultValues: brand ? brandFields(brand) : initialBrand,
  });
  const {
    register,
    setValue,
    setError: setFieldError,
    watch,
    handleSubmit,
    reset,
    formState: { isDirty, errors },
  } = form;
  const [name, slug, categoryIds, logo, banner, metaTitle, metaDescription] = watch([
    'name',
    'slug',
    'categoryIds',
    'logo',
    'banner',
    'metaTitle',
    'metaDescription',
  ]);
  const cancel = brand ? brandsPath + '/' + brand.id : brandsPath;

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !saved.current &&
      (isDirty || preparing || save.isPending) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  useEffect(() => {
    if (!isDirty && !preparing && !save.isPending) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!saved.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [isDirty, preparing, save.isPending]);

  function submit(values: BrandInput) {
    if (preparing || save.isPending) return;
    setError('');
    save.mutate(
      { values, id: brand?.id },
      {
        onSuccess: (record) => {
          saved.current = true;
          toast.success(brand ? 'Brand updated' : 'Brand created');
          void navigate(brandsPath + '/' + record.id, { replace: true });
        },
        onError: (failure) => {
          toast.error(failure.message);
          if (failure instanceof ApiError && failure.field && failure.field in values) {
            setFieldError(
              failure.field as keyof BrandInput,
              { type: 'server', message: failure.message },
              { shouldFocus: true },
            );
          } else setError(failure.message);
        },
      },
    );
  }

  const fieldProps = (field: keyof BrandInput) => ({
    id: 'brand-' + field,
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? 'brand-' + field + '-error' : undefined,
  });
  const fieldError = (field: keyof BrandInput) =>
    errors[field]?.message && (
      <small id={'brand-' + field + '-error'} role="alert">
        {errors[field]?.message}
      </small>
    );

  return (
    <div className="brand-page brand-editor">
      <PageHeader
        title={brand ? 'Edit brand' : 'Add brand'}
        description={
          brand
            ? 'Update ' + brand.name + ' and its marketplace settings.'
            : 'Create a brand profile for the marketplace catalog.'
        }
      >
        <Button asChild variant="outline">
          <Link to={cancel}>
            <ArrowLeft /> {brand ? 'Back to details' : 'All brands'}
          </Link>
        </Button>
      </PageHeader>
      <form className="brand-form" onSubmit={handleSubmit(submit)} noValidate>
        <fieldset disabled={save.isPending} className="brand-form-sections">
          <section className="surface brand-section" aria-labelledby="brand-general">
            <h2 id="brand-general">General information</h2>
            <div className="brand-fields">
              {textFields.map(([field, label, limit]) => {
                const props = register(field, {
                  onChange: (event) => {
                    if (field === 'slug') manualSlug.current = true;
                    if (field === 'name' && !manualSlug.current) {
                      setValue(
                        'slug',
                        makeSlug(String(event.target.value)).slice(0, 120).replace(/-$/, ''),
                        { shouldDirty: true, shouldValidate: true },
                      );
                    }
                  },
                });
                return (
                  <div
                    className={
                      'form-field' +
                      (field === 'description' || field === 'website' ? ' brand-field-wide' : '')
                    }
                    key={field}
                  >
                    <label htmlFor={'brand-' + field}>{label}</label>
                    {field === 'description' ? (
                      <textarea rows={3} maxLength={limit} {...props} {...fieldProps(field)} />
                    ) : (
                      <input
                        type={field === 'website' ? 'url' : 'text'}
                        required={field === 'name' || field === 'slug'}
                        maxLength={limit}
                        {...props}
                        {...fieldProps(field)}
                      />
                    )}
                    {fieldError(field)}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="surface brand-section" aria-labelledby="brand-associations">
            <h2 id="brand-associations">Category associations</h2>
            <BrandCategoryPicker
              key={resetKey}
              categories={categories}
              selected={categoryIds}
              error={errors.categoryIds?.message}
              change={(ids) =>
                setValue('categoryIds', ids, { shouldDirty: true, shouldValidate: true })
              }
            />
          </section>
          <section className="surface brand-section" aria-labelledby="brand-media">
            <h2 id="brand-media">Media management</h2>
            <div className="brand-fields">
              {(['logo', 'banner'] as const).map((kind) => (
                <div key={kind + resetKey}>
                  <BrandMediaField
                    kind={kind}
                    value={kind === 'logo' ? logo : banner}
                    onChange={(value) =>
                      setValue(kind, value, { shouldDirty: true, shouldValidate: true })
                    }
                    onBusy={(busy) => setBusyMedia((old) => ({ ...old, [kind]: busy }))}
                  />
                  {fieldError(kind)}
                </div>
              ))}
            </div>
          </section>
          <section className="surface brand-section" aria-labelledby="brand-display">
            <h2 id="brand-display">Visibility &amp; display</h2>
            <div className="brand-fields">
              <label className="brand-switch">
                <input type="checkbox" role="switch" {...register('active')} />
                <span>
                  <strong>Active</strong>
                  <small>Allow new product assignments.</small>
                </span>
              </label>
              <label className="brand-switch">
                <input type="checkbox" role="switch" {...register('featured')} />
                <span>
                  <strong>Featured</strong>
                  <small>Eligible for featured placement while active.</small>
                </span>
              </label>
              <div className="form-field">
                <label htmlFor="brand-displayOrder">Display order</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  {...register('displayOrder', { valueAsNumber: true })}
                  {...fieldProps('displayOrder')}
                />
                {fieldError('displayOrder')}
              </div>
            </div>
          </section>
          <section className="surface brand-section" aria-labelledby="brand-seo">
            <h2 id="brand-seo">SEO information</h2>
            <div className="brand-fields">
              <div className="form-field brand-field-wide">
                <label htmlFor="brand-metaTitle">Meta title</label>
                <input maxLength={60} {...register('metaTitle')} {...fieldProps('metaTitle')} />
                {fieldError('metaTitle')}
              </div>
              <div className="form-field brand-field-wide">
                <label htmlFor="brand-metaDescription">Meta description</label>
                <textarea
                  rows={3}
                  maxLength={160}
                  {...register('metaDescription')}
                  {...fieldProps('metaDescription')}
                />
                {fieldError('metaDescription')}
              </div>
              <div className="brand-seo-preview brand-field-wide">
                <span>Search preview</span>
                <strong>{metaTitle || name || 'Brand title'}</strong>
                <small>{'/brands/' + (slug || 'brand-slug')}</small>
                <p>{metaDescription || 'Add a meta description to preview it here.'}</p>
              </div>
            </div>
          </section>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="brand-form-actions">
          <Button asChild variant="outline">
            <Link to={cancel}>Cancel</Link>
          </Button>
          <Button
            variant="outline"
            disabled={!isDirty || preparing || save.isPending}
            onClick={() => {
              reset();
              manualSlug.current = Boolean(brand);
              setError('');
              setResetKey((key) => key + 1);
            }}
          >
            <RotateCcw /> Reset form
          </Button>
          <Button type="submit" disabled={preparing || save.isPending}>
            <Save /> {save.isPending ? 'Saving…' : brand ? 'Save changes' : 'Save brand'}
          </Button>
        </div>
      </form>
      <DialogPanel
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        title="Leave this page?"
        description={
          save.isPending
            ? 'A brand update is in progress.'
            : 'Your unsaved brand changes will be discarded.'
        }
      >
        <div className="dialog-actions">
          <Button
            variant="outline"
            onClick={() => {
              if (blocker.state === 'blocked') blocker.reset();
            }}
          >
            Keep editing
          </Button>
          <Button
            variant="destructive"
            disabled={save.isPending}
            onClick={() => {
              if (blocker.state === 'blocked') blocker.proceed();
            }}
          >
            Discard changes
          </Button>
        </div>
      </DialogPanel>
    </div>
  );
}
