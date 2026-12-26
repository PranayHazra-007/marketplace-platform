import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Plus, Power } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/utils/format';
import { CategoryActionDialog, type PendingCategoryAction } from '../components/CategoryActions';
import { CategoryMedia } from '../components/CategoryMedia';
import { categoriesPath, iconLabels, maxCategoryDepth } from '../constants';
import { queryCategories } from '../hooks/use-categories';

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function CategoryDetailsPage() {
  const id = useParams().id ?? '';
  const query = useQuery(queryCategories.details(id));
  const [pending, setPending] = useState<PendingCategoryAction | null>(null);

  if (query.isPending) return <LoadingSkeleton label="Loading category details" />;
  if (query.isError)
    return (
      <div className="category-page">
        <PageHeader title="Category details">
          <Button asChild variant="outline">
            <Link to={categoriesPath}>
              <ArrowLeft /> All categories
            </Link>
          </Button>
        </PageHeader>
        <div className="surface">
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </div>
      </div>
    );

  const { category, children } = query.data;
  const parent = category.path.at(-2);
  const path = categoriesPath + '/' + id;
  return (
    <div className="category-page">
      <PageHeader title={category.name} description={'Category details · ' + category.slug}>
        <Button asChild variant="outline">
          <Link to={categoriesPath}>
            <ArrowLeft /> All categories
          </Link>
        </Button>
        <Button permission="catalog.categories.update"
          variant="outline"
          onClick={(event) =>
            setPending({
              ids: [id],
              action: category.active ? 'deactivate' : 'activate',
              label: category.name,
              trigger: event.currentTarget,
            })
          }
        >
          <Power /> {category.active ? 'Deactivate' : 'Activate'}
        </Button>
        {category.depth < maxCategoryDepth && (
          <Button asChild variant="outline">
            <Link to={categoriesPath + '/create?parent=' + id}>
              <Plus /> Add subcategory
            </Link>
          </Button>
        )}
        <Button asChild>
          <Link to={path + '/edit'}>
            <Pencil /> Edit category
          </Link>
        </Button>
      </PageHeader>
      <div className="category-detail-grid">
        <section className="surface category-section">
          <h2>General information</h2>
          <div className="category-detail-identity">
            <CategoryMedia
              icon={category.icon}
              image={category.image}
              className="category-image-preview"
            />
            <div>
              <p>{category.description || 'No description provided.'}</p>
              <div className="category-inline-actions">
                <StatusBadge status={category.active ? 'Active' : 'Inactive'} />
                {category.featured && <StatusBadge status="Featured" />}
              </div>
            </div>
          </div>
          <nav aria-label="Category hierarchy" className="category-path">
            {category.path.map((item, index) => (
              <span key={item.id}>
                {index !== 0 && <span aria-hidden="true"> / </span>}
                {item.id === id ? (
                  <strong>{item.name}</strong>
                ) : (
                  <Link className="category-link" to={categoriesPath + '/' + item.id}>
                    {item.name}
                  </Link>
                )}
              </span>
            ))}
          </nav>
          <dl className="category-data">
            <div>
              <dt>Parent category</dt>
              <dd>
                {parent ? (
                  <Link className="category-link" to={categoriesPath + '/' + parent.id}>
                    {parent.name}
                  </Link>
                ) : (
                  'None (root)'
                )}
              </dd>
            </div>
            <div>
              <dt>Hierarchy depth</dt>
              <dd>
                {category.depth} of {maxCategoryDepth}
              </dd>
            </div>
            <div>
              <dt>Product count</dt>
              <dd>{formatNumber(category.productCount)}</dd>
            </div>
            <div>
              <dt>Display order</dt>
              <dd>{category.displayOrder}</dd>
            </div>
            <div>
              <dt>Icon</dt>
              <dd>{iconLabels[category.icon]}</dd>
            </div>
            <div>
              <dt>Storefront visibility</dt>
              <dd>{category.storefrontVisible ? 'Visible' : 'Hidden'}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>
                <time dateTime={category.createdAt}>
                  {dateTime.format(new Date(category.createdAt))}
                </time>
              </dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>
                <time dateTime={category.updatedAt}>
                  {dateTime.format(new Date(category.updatedAt))}
                </time>
              </dd>
            </div>
          </dl>
        </section>
        <div className="category-detail-side">
          <section className="surface category-section">
            <h2>Child categories ({category.childCount})</h2>
            {children.length ? (
              <ul className="category-child-list">
                {children.map((item) => (
                  <li key={item.id}>
                    <CategoryMedia icon={item.icon} image={item.image} />
                    <Link className="category-link" to={categoriesPath + '/' + item.id}>
                      {item.name}
                    </Link>
                    <StatusBadge status={item.active ? 'Active' : 'Inactive'} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No subcategories"
                description="This category has no direct children."
              />
            )}
          </section>
          <section className="surface category-section">
            <h2>SEO information</h2>
            <dl className="category-data category-seo-data">
              <div>
                <dt>Meta title</dt>
                <dd>{category.metaTitle || '—'}</dd>
              </div>
              <div>
                <dt>Meta description</dt>
                <dd>{category.metaDescription || '—'}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
      <CategoryActionDialog pending={pending} onClose={() => setPending(null)} />
    </div>
  );
}
