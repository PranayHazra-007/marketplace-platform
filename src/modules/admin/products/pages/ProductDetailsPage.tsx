import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy, ExternalLink, Pencil, Star } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { attributeService } from '@/modules/admin/attributes/services/attributes';
import { ProductImageGallery } from '../components/ProductImageGallery';
import { ProductRatingPanel } from '../../reviews/shared/ProductRatingPanel';
import { productsPath } from '../constants';
import { productQueries, useDuplicateProduct, useProductAction } from '../hooks/use-products';
import { inr, productGalleryImages, productSpriteIndex, statusLabel } from '../utils/products';
import '../products.css';

const tabs = [
  'General information',
  'Specifications',
  'Variants & pricing',
  'Inventory summary',
  'Shipping & policies',
  'SEO',
  'Approval history',
  'Activity history',
] as const;

type Tab = (typeof tabs)[number];
type Action = Parameters<ReturnType<typeof useProductAction>['mutateAsync']>[0]['action'];

type DetailFieldProps = { label: string; value: string; alert?: boolean };
function DetailField({ label, value, alert = false }: DetailFieldProps) {
  return (
    <div className={'product-detail-field' + (alert ? ' product-detail-field-alert' : '')}>
      <span className="product-detail-field-label">{label}</span>
      <strong>{value || 'Not provided'}</strong>
    </div>
  );
}

export default function ProductDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const query = useQuery(productQueries.detail(id));
  const effective = useQuery({
    queryKey: ['admin', 'attributes', 'effective', query.data?.product.categoryId],
    queryFn: ({ signal }) =>
      attributeService.effective(query.data?.product.categoryId ?? '', signal),
    enabled: Boolean(query.data?.product.categoryId),
  });
  const action = useProductAction();
  const duplicate = useDuplicateProduct();
  if (query.isPending) return <LoadingSkeleton label="Loading product details" />;
  if (query.isError)
    return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;

  const { product, history } = query.data;
  async function update(next: Action) {
    let reason = '';
    if (next === 'reject' || next === 'request-changes') {
      reason = window.prompt('Enter a reason for the seller:') ?? '';
      if (!reason.trim()) return;
    }
    if (
      ['publish', 'unpublish', 'archive', 'delete'].includes(next) &&
      !window.confirm('Confirm ' + next + ' product?')
    )
      return;
    try {
      await action.mutateAsync({ id, action: next, reason });
      if (next === 'delete') navigate(productsPath);
    } catch {
      // The mutation displays the API error notification.
    }
  }

  return (
    <div className="product-page product-details-page">
      <PageHeader title={product.name} description={product.shortDescription || product.code}>
        <Button variant="outline" asChild>
          <Link to={productsPath}>
            <ArrowLeft /> Products
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={productsPath + '/' + id + '/preview'}>
            <ExternalLink /> Preview
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={productsPath + '/' + id + '/edit'}>
            <Pencil /> Edit
          </Link>
        </Button>
        <Button permission="catalog.products.create" variant="outline" onClick={() => void duplicate.mutateAsync(id)}>
          <Copy /> Duplicate
        </Button>
      </PageHeader>

      <section className="surface product-detail-hero">
        <ProductImageGallery
          images={productGalleryImages(product)}
          name={product.name}
          spriteIndex={productSpriteIndex(product)}
        />
        <div className="product-detail-summary">
          <div className="product-detail-summary-heading">
            <div>
              <span className="product-detail-eyebrow">
                {product.code} · {statusLabel(product.type)}
              </span>
              <h2>{product.name}</h2>
              <p>{product.shortDescription || 'No short description provided.'}</p>
            </div>
            <div className="product-detail-badges">
              <StatusBadge status={statusLabel(product.approval)} />
              <StatusBadge status={statusLabel(product.publication)} />
              <StatusBadge status={statusLabel(product.stockStatus)} />
            </div>
          </div>
          <p className="product-detail-description">
            {product.description || 'No full description provided.'}
          </p>
          <div className="product-detail-meta-grid">
            <DetailField label="Category" value={product.categoryName} />
            <DetailField label="Brand" value={product.brandName} />
            <DetailField label="Seller" value={product.sellerStore} />
            <DetailField label="Purchasable SKUs" value={String(product.variantCount)} />
          </div>
          <div className="product-detail-price-row">
            <div>
              <span className="product-detail-field-label">Selling price</span>
              <strong>
                {inr(product.minSellingMinor)}
                {product.minSellingMinor !== product.maxSellingMinor
                  ? ' – ' + inr(product.maxSellingMinor)
                  : ''}
              </strong>
            </div>
            <div>
              <span className="product-detail-field-label">Stock</span>
              <strong>
                {product.totalStock} total · {product.availableStock} available
              </strong>
            </div>
            {product.featured && <StatusBadge status="Featured" />}
          </div>
          <div className="product-detail-actions">
            {(product.approval === 'pending-review' || product.approval === 'under-review') && (
              <Button permission="catalog.products.approve" size="sm" onClick={() => void update('approve')}>Approve</Button>
            )}
            {product.sellerId && product.approval !== 'approved' && (
              <Button permission="catalog.products.approve" size="sm" variant="outline" onClick={() => void update('review')}>
                Start review
              </Button>
            )}
            {(product.approval === 'pending-review' || product.approval === 'under-review') && (
              <Button permission="catalog.products.reject" size="sm" variant="outline" onClick={() => void update('reject')}>Reject</Button>
            )}
            {product.publication !== 'published' && product.publication !== 'archived' &&
              (!product.sellerId || product.approval === 'approved') && (
                <Button permission="catalog.products.publish" size="sm" variant="outline" onClick={() => void update('publish')}>
                  Publish
                </Button>
              )}
            {product.publication === 'published' && (
              <Button permission="catalog.products.publish" size="sm" variant="outline" onClick={() => void update('unpublish')}>
                Unpublish
              </Button>
            )}
            <Button permission="catalog.products.update"
              size="sm"
              variant="outline"
              onClick={() => void update(product.featured ? 'unfeature' : 'feature')}
            >
              <Star /> {product.featured ? 'Remove featured' : 'Feature'}
            </Button>
            {product.publication !== 'archived' && (
              <Button permission="catalog.products.publish" size="sm" variant="outline" onClick={() => void update('archive')}>
                Archive
              </Button>
            )}
            {product.publication !== 'published' && product.totalStock === 0 && (
              <Button permission="catalog.products.delete" size="sm" variant="destructive" onClick={() => void update('delete')}>
                Delete product
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="cu">
        <ProductRatingPanel productId={product.id} />
      </div>

      <section className="surface product-detail-content-card">
        <div className="product-detail-tabs" role="tablist" aria-label="Product details">
          {tabs.map((item) => (
            <Button
              role="tab"
              aria-selected={tab === item}
              aria-controls="product-detail-tab-panel"
              id={'product-tab-' + item.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}
              variant={tab === item ? 'default' : 'outline'}
              size="sm"
              key={item}
              onClick={() => setTab(item)}
            >
              {item}
            </Button>
          ))}
        </div>
        <div
          className="product-detail-body"
          role="tabpanel"
          id="product-detail-tab-panel"
          aria-labelledby={'product-tab-' + tab.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}
        >
          {tab === 'General information' && (
            <div className="product-detail-info-grid">
              <DetailField label="Product code" value={product.code} />
              <DetailField label="Product type" value={statusLabel(product.type)} />
              <DetailField label="Slug" value={product.slug} />
              <DetailField label="Tags" value={product.tags.join(', ') || 'None'} />
              <DetailField label="Created by" value={product.createdBy} />
              <DetailField label="Created" value={new Date(product.createdAt).toLocaleString('en-IN')} />
              <DetailField label="Last updated" value={new Date(product.updatedAt).toLocaleString('en-IN')} />
              {product.rejectionReason && (
                <DetailField label="Review feedback" value={product.rejectionReason} alert />
              )}
            </div>
          )}
          {tab === 'Specifications' && (
            <div className="product-detail-info-grid">
              {Object.entries(product.attributeValues).map(([key, value]) => {
                const attribute = effective.data?.find((item) => item.attribute.id === key);
                const values = effective.data?.flatMap((item) => item.values) ?? [];
                const label = Array.isArray(value)
                  ? value.map((id) => values.find((item) => item.id === id)?.label ?? id).join(', ')
                  : values.find((item) => item.id === value)?.label ?? String(value);
                return <DetailField key={key} label={attribute?.attribute.name ?? key} value={label} />;
              })}
              {!Object.keys(product.attributeValues).length && <p>No specifications entered.</p>}
            </div>
          )}
          {tab === 'Variants & pricing' && (
            <div className="product-table-wrap">
              <table className="product-variant-table">
                <thead>
                  <tr><th>SKU</th><th>Barcode</th><th>Combination</th><th>MRP</th><th>Selling</th><th>Stock</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {product.skus.map((sku) => (
                    <tr key={sku.id}>
                      <td>{sku.code}</td>
                      <td>{sku.barcode || '—'}</td>
                      <td>
                        {Object.entries(sku.combination).map(([attributeId, valueId]) => {
                          const item = effective.data?.find((entry) => entry.attribute.id === attributeId);
                          return `${item?.attribute.name ?? attributeId}: ${item?.values.find((option) => option.id === valueId)?.label ?? valueId}`;
                        }).join(', ') || 'Simple SKU'}
                      </td>
                      <td>{inr(sku.mrpMinor)}</td>
                      <td>{inr(sku.sellingMinor)}</td>
                      <td>{sku.stockQuantity ?? 0}</td>
                      <td><StatusBadge status={sku.active ? 'Active' : 'Inactive'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'Inventory summary' && (
            <div className="product-detail-info-grid">
              {product.skus.map((sku) => (
                <DetailField
                  key={sku.id}
                  label={sku.code}
                  value={`${sku.stockQuantity ?? 0} units · threshold ${sku.lowStockThreshold} · ${sku.trackInventory ? 'tracking enabled' : 'not tracked'}`}
                />
              ))}
            </div>
          )}
          {tab === 'Shipping & policies' && (
            <div className="product-detail-info-grid">
              <DetailField label="Product" value={product.physical ? 'Physical product' : 'Digital product'} />
              <DetailField label="Shipping class" value={product.shippingClass} />
              <DetailField label="Handling time" value={`${product.handlingDays} days`} />
              <DetailField label="Weight" value={product.weightGrams === null ? 'Not specified' : `${product.weightGrams} g`} />
              <DetailField label="Dimensions" value={product.dimensionsMm ? `${product.dimensionsMm.length} × ${product.dimensionsMm.width} × ${product.dimensionsMm.height} mm` : 'Not specified'} />
              <DetailField label="Free shipping" value={product.freeShipping ? 'Eligible' : 'No'} />
              <DetailField label="Fragile" value={product.fragile ? 'Yes' : 'No'} />
              <DetailField label="Returns" value={product.returnEligible ? `${product.returnDays} days` : 'Not eligible'} />
              <DetailField label="Replacement" value={product.replacementEligible ? `${product.replacementDays} days` : 'Not eligible'} />
              <DetailField label="Refund" value={product.refundEligible ? 'Eligible' : 'Not eligible'} />
              <DetailField label="Cancellation" value={product.cancellationEligible ? 'Eligible' : 'Not eligible'} />
              <DetailField label="Warranty" value={[product.warrantyType, product.warrantyDuration, product.warranty].filter(Boolean).join(' · ') || 'Not specified'} />
            </div>
          )}
          {tab === 'SEO' && (
            <div className="product-detail-info-grid">
              <DetailField label="Meta title" value={product.metaTitle} />
              <DetailField label="Meta description" value={product.metaDescription} />
              <DetailField label="SEO slug" value={product.seoSlug} />
              <DetailField label="Visibility" value={product.visibility + (product.scheduledAt ? ' · scheduled ' + product.scheduledAt : '')} />
              <DetailField label="Tax class" value={product.taxClass} />
              <DetailField label="Tax mode" value={product.taxInclusive ? 'Tax inclusive' : 'Tax exclusive'} />
              <DetailField label="HSN" value={product.hsn || 'Not specified'} />
            </div>
          )}
          {tab === 'Approval history' && <History items={history} />}
          {tab === 'Activity history' && <History items={history} />}
        </div>
      </section>
    </div>
  );
}

function History({
  items,
}: {
  items: { id: string; action: string; actor: string; reason: string; at: string }[];
}) {
  return items.length ? (
    <div className="product-history-list">
      {items.slice().reverse().map((item) => (
        <article className="product-history-item" key={item.id}>
          <strong>{statusLabel(item.action)}</strong>
          <span>{item.actor} · {new Date(item.at).toLocaleString('en-IN')}</span>
          {item.reason && <p>{item.reason}</p>}
        </article>
      ))}
    </div>
  ) : (
    <p>No review or activity events recorded.</p>
  );
}
