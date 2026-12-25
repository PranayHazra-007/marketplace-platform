import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Save } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useBlocker, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { ApiError } from '@/services/api/client';
import { categoriesPath, categoryIcons, iconLabels, maxCategoryDepth } from '../constants';
import { useSaveCategory } from '../hooks/use-categories';
import { categorySchema } from '../schemas/category';
import type { Category, CategoryInput } from '../types';
import { categoryFields, initialCategory, makeSlug } from '../utils/categories';
import { CategoryImageField } from './CategoryImageField';
import { CategoryMedia } from './CategoryMedia';

function Field({
  name,
  label,
  error,
  children,
  wide,
}: {
  name: string;
  label: string;
  error?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={'form-field' + (wide ? ' category-field-wide' : '')}>
      <label htmlFor={name}>{label}</label>
      {children}
      {error && (
        <small id={name + '-error'} role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

export function CategoryForm({
  categories,
  category,
  parentId,
}: {
  categories: Category[];
  category?: Category;
  parentId?: string | null;
}) {
  const navigate = useNavigate();
  const save = useSaveCategory();
  const [preparing, setPreparing] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const customSlug = useRef(Boolean(category));
  const saved = useRef(false);
  const defaults = category
    ? categoryFields(category)
    : { ...initialCategory, parentId: parentId ?? null };
  const {
    register,
    watch,
    setValue,
    setError,
    clearErrors,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: defaults,
  });
  const [name, slug, parent, image, icon, metaTitle, metaDescription] = watch([
    'name',
    'slug',
    'parentId',
    'image',
    'icon',
    'metaTitle',
    'metaDescription',
  ]);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !saved.current &&
      (isDirty || preparing || save.isPending) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  const cancelPath = category ? categoriesPath + '/' + category.id : categoriesPath;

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

  const subtreeDepth = category
    ? categories.reduce((depth, item) => {
        const index = item.path.findIndex(({ id }) => id === category.id);
        return index < 0 ? depth : Math.max(depth, item.depth - index);
      }, 1)
    : 1;
  const choices = categories.filter(
    (item) =>
      !item.path.some(({ id }) => id === category?.id) &&
      item.depth + subtreeDepth <= maxCategoryDepth,
  );
  const currentParent = categories.find(({ id }) => id === parent);
  const invalidParent = Boolean(parent && !choices.some(({ id }) => id === parent));

  function submit(values: CategoryInput) {
    if (invalidParent) {
      setError('parentId', { message: 'Choose a valid parent for this category.' });
      return;
    }
    if (preparing || save.isPending) return;
    setSubmitError('');
    save.mutate(
      { values, id: category?.id },
      {
        onSuccess: (record) => {
          saved.current = true;
          toast.success(category ? 'Category updated' : 'Category created');
          void navigate(categoriesPath + '/' + record.id, { replace: true });
        },
        onError: (error) => {
          toast.error(error.message);
          if (error instanceof ApiError && error.field && error.field in values) {
            setError(
              error.field as keyof CategoryInput,
              { type: 'server', message: error.message },
              { shouldFocus: true },
            );
          } else setSubmitError(error.message);
        },
      },
    );
  }

  function accessibility(field: keyof CategoryInput) {
    return {
      'aria-invalid': Boolean(errors[field]),
      'aria-describedby': errors[field] ? field + '-error' : undefined,
    };
  }

  return (
    <div className="category-page category-editor">
      <PageHeader
        title={category ? 'Edit category' : 'Create category'}
        description={
          category
            ? 'Update ' + category.name + ' and its catalog settings.'
            : 'Add a root category or place it under an existing category.'
        }
      >
        <Button asChild variant="outline">
          <Link to={cancelPath}>
            <ArrowLeft /> {category ? 'Back to details' : 'All categories'}
          </Link>
        </Button>
      </PageHeader>
      <form className="category-form" onSubmit={handleSubmit(submit)} noValidate>
        <fieldset className="category-form-body" disabled={save.isPending}>
          <section className="surface category-section" aria-labelledby="category-general">
            <h2 id="category-general">General information</h2>
            <div className="category-field-grid">
              <Field name="name" label="Category name" error={errors.name?.message}>
                <input
                  id="name"
                  required
                  maxLength={100}
                  {...register('name', {
                    onChange: (event) => {
                      if (!customSlug.current)
                        setValue('slug', makeSlug(String(event.target.value)), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                    },
                  })}
                  {...accessibility('name')}
                />
              </Field>
              <Field name="slug" label="Category slug" error={errors.slug?.message}>
                <input
                  id="slug"
                  required
                  maxLength={120}
                  spellCheck={false}
                  {...register('slug', {
                    onChange: () => {
                      customSlug.current = true;
                    },
                  })}
                  {...accessibility('slug')}
                />
              </Field>
              <Field name="parentId" label="Parent category" error={errors.parentId?.message} wide>
                <FilterDropdown
                  id="parentId"
                  value={parent ?? ''}
                  {...accessibility('parentId')}
                  onChange={(event) => {
                    clearErrors('parentId');
                    setValue('parentId', event.target.value || null, { shouldDirty: true });
                  }}
                >
                  <option value="">None (root category)</option>
                  {invalidParent && (
                    <option value={parent ?? ''} disabled>
                      {currentParent?.name ?? 'Unavailable parent'} (unavailable)
                    </option>
                  )}
                  {choices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.path.map((part) => part.name).join(' / ')}
                    </option>
                  ))}
                </FilterDropdown>
                <p className="category-field-hint">
                  Up to {maxCategoryDepth} hierarchy levels, including the root.
                </p>
                {invalidParent && (
                  <p className="category-field-hint">
                    This parent is unavailable. Select another parent or create a root category.
                  </p>
                )}
                {currentParent && !currentParent.storefrontVisible && (
                  <p className="category-field-hint">
                    This category will be hidden from the storefront while an ancestor is inactive.
                  </p>
                )}
              </Field>
              <Field
                name="description"
                label="Description"
                error={errors.description?.message}
                wide
              >
                <textarea
                  id="description"
                  maxLength={1000}
                  rows={4}
                  {...register('description')}
                  {...accessibility('description')}
                />
              </Field>
            </div>
          </section>
          <section className="surface category-section" aria-labelledby="category-media">
            <h2 id="category-media">Media</h2>
            <div className="form-field">
              <span>Category image</span>
              <CategoryImageField
                value={image}
                icon={icon}
                preparing={preparing}
                onPreparing={setPreparing}
                onChange={(value) =>
                  setValue('image', value, { shouldDirty: true, shouldValidate: true })
                }
              />
              {errors.image && <small role="alert">{errors.image.message}</small>}
            </div>
            <fieldset className="category-icon-picker">
              <legend>Category icon</legend>
              <div>
                {categoryIcons.map((option) => (
                  <label key={option}>
                    <input type="radio" value={option} {...register('icon')} />
                    <CategoryMedia icon={option} />
                    <span>{iconLabels[option]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
          <section className="surface category-section" aria-labelledby="category-display">
            <h2 id="category-display">Visibility &amp; display</h2>
            <div className="category-field-grid">
              <label className="category-switch">
                <input type="checkbox" role="switch" {...register('active')} />
                <span>
                  <strong>Active</strong>
                  <small>Eligible for storefront visibility.</small>
                </span>
              </label>
              <label className="category-switch">
                <input type="checkbox" role="switch" {...register('featured')} />
                <span>
                  <strong>Featured</strong>
                  <small>Mark this category for merchandising.</small>
                </span>
              </label>
              <Field name="displayOrder" label="Display order" error={errors.displayOrder?.message}>
                <input
                  id="displayOrder"
                  type="number"
                  min={0}
                  max={9999}
                  step={1}
                  {...register('displayOrder', { valueAsNumber: true })}
                  {...accessibility('displayOrder')}
                />
              </Field>
            </div>
          </section>
          <section className="surface category-section" aria-labelledby="category-seo">
            <h2 id="category-seo">SEO information</h2>
            <div className="category-field-grid">
              <Field name="metaTitle" label="Meta title" error={errors.metaTitle?.message} wide>
                <input
                  id="metaTitle"
                  maxLength={60}
                  {...register('metaTitle')}
                  {...accessibility('metaTitle')}
                />
              </Field>
              <Field
                name="metaDescription"
                label="Meta description"
                error={errors.metaDescription?.message}
                wide
              >
                <textarea
                  id="metaDescription"
                  maxLength={160}
                  rows={3}
                  {...register('metaDescription')}
                  {...accessibility('metaDescription')}
                />
              </Field>
              <div className="category-seo-preview category-field-wide">
                <span>Search preview</span>
                <strong>{metaTitle || name || 'Category title'}</strong>
                <small>{'/categories/' + (slug || 'category-slug')}</small>
                <p>{metaDescription || 'Add a meta description to preview it here.'}</p>
              </div>
            </div>
          </section>
        </fieldset>
        {submitError && (
          <p className="form-error" role="alert">
            {submitError}
          </p>
        )}
        <div className="category-form-actions">
          <Button asChild variant="outline">
            <Link to={cancelPath}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={preparing || save.isPending}>
            <Save /> {save.isPending ? 'Saving…' : category ? 'Save changes' : 'Save category'}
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
            ? 'A category update is in progress.'
            : 'Your unsaved category changes will be discarded.'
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
