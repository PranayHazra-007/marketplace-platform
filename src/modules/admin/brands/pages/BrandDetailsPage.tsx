import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Badge,
  ExternalLink,
  Layers3,
  Package,
  Pencil,
  Power,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { categoriesPath } from '@/modules/admin/categories/constants';
import { formatNumber } from '@/utils/format';
import { BrandActionDialog, type PendingBrandAction } from '../components/BrandActions';
import { BrandLogo, BrandStatus } from '../components/BrandIdentity';
import { brandActionLabels, brandsPath } from '../constants';
import { queryBrands } from '../hooks/use-brands';
import type { BrandAction } from '../types';

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function BrandDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const query = useQuery(queryBrands.detail(id));
  const [pending, setPending] = useState<PendingBrandAction | null>(null);
  const back = (
    <Button asChild variant="outline">
      <Link to={brandsPath}>
        <ArrowLeft /> All brands
      </Link>
    </Button>
  );
  if (query.isPending) return <LoadingSkeleton label="Loading brand details" />;
  if (query.isError)
    return (
      <div className="brand-page">
        <PageHeader title="Brand details">{back}</PageHeader>
        <div className="surface">
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </div>
      </div>
    );
  const brand = query.data;
  const status = brand.active ? 'deactivate' : 'activate';
  const featured = brand.featured ? 'unfeature' : 'feature';
  const confirm = (action: BrandAction, trigger: HTMLElement) =>
    setPending({ ids: [id], action, label: brand.name, trigger });
  const stats = [
    [Package, 'Total products', brand.totalProducts],
    [Badge, 'Active products', brand.activeProducts],
    [Store, 'Associated sellers', brand.associatedSellers],
    [Layers3, 'Associated categories', brand.categories.length],
  ] as const;

  return (
    <div className="brand-page">
      <PageHeader
        title={brand.name}
        description={brand.code ? 'Brand code ' + brand.code : brand.slug}
      >
        {back}
        <Button asChild>
          <Link to={brandsPath + '/' + id + '/edit'}>
            <Pencil /> Edit brand
          </Link>
        </Button>
      </PageHeader>
      <section className="surface brand-overview" aria-label="Brand overview">
        <div className="brand-cover">
          {brand.banner && <img src={brand.banner} alt={brand.name + ' banner'} />}
        </div>
        <div className="brand-overview-body">
          <BrandLogo brand={brand} className="brand-detail-logo" />
          <div className="brand-overview-information">
            <BrandStatus brand={brand} />
            <p>{brand.description || 'No description provided.'}</p>
            <div className="brand-inline">
              <span className="muted">{brand.country || 'Country unspecified'}</span>
              {brand.website && (
                <a
                  className="brand-link"
                  href={brand.website}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink /> Visit website
                </a>
              )}
            </div>
          </div>
          <div className="brand-inline brand-overview-actions">
            <Button permission="catalog.brands.update" variant="outline" onClick={(event) => confirm(status, event.currentTarget)}>
              <Power /> {brandActionLabels[status]}
            </Button>
            <Button permission="catalog.brands.update" variant="outline" onClick={(event) => confirm(featured, event.currentTarget)}>
              <Star /> {brandActionLabels[featured]}
            </Button>
            <Button permission="catalog.brands.delete"
              variant="destructive"
              onClick={(event) => confirm('delete', event.currentTarget)}
            >
              <Trash2 /> Delete brand
            </Button>
          </div>
        </div>
      </section>
      <section className="brand-detail-metrics" aria-label="Brand statistics">
        {stats.map(([Icon, label, value]) => (
          <article key={label} className="surface stat-card">
            <div className="stat-top">
              <span className="stat-icon tone-blue">
                <Icon />
              </span>
              <h2>{label}</h2>
            </div>
            <div className="stat-value">{formatNumber(value)}</div>
          </article>
        ))}
      </section>
      <div className="brand-detail-grid">
        <section className="surface brand-section">
          <h2>Category associations</h2>
          {brand.categories.length ? (
            <ul className="brand-chips">
              {brand.categories.map((category) => (
                <li className="brand-chip" key={category.id}>
                  <Link className="brand-link" to={categoriesPath + '/' + category.id}>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No associated categories.</p>
          )}
          <p className="muted">Product and seller counts come from linked mock catalog records.</p>
          <dl className="brand-data">
            <div>
              <dt>New product assignments</dt>
              <dd>{brand.assignable ? 'Available' : 'Unavailable'}</dd>
            </div>
            <div>
              <dt>Featured storefront eligibility</dt>
              <dd>{brand.storefrontFeatured ? 'Eligible' : 'Ineligible'}</dd>
            </div>
            <div>
              <dt>Display order</dt>
              <dd>{brand.displayOrder}</dd>
            </div>
            <div>
              <dt>Slug</dt>
              <dd>{brand.slug}</dd>
            </div>
          </dl>
        </section>
        <section className="surface brand-section">
          <h2>SEO and audit information</h2>
          <dl className="brand-data">
            <div>
              <dt>Meta title</dt>
              <dd>{brand.metaTitle || '—'}</dd>
            </div>
            <div>
              <dt>Meta description</dt>
              <dd>{brand.metaDescription || '—'}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>
                <time dateTime={brand.createdAt}>{dateTime.format(new Date(brand.createdAt))}</time>
              </dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>
                <time dateTime={brand.updatedAt}>{dateTime.format(new Date(brand.updatedAt))}</time>
              </dd>
            </div>
          </dl>
        </section>
      </div>
      <BrandActionDialog
        pending={pending}
        onClose={() => setPending(null)}
        onSuccess={(action) => {
          if (action === 'delete') void navigate(brandsPath, { replace: true });
        }}
      />
    </div>
  );
}
