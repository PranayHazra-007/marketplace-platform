import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { attributeService } from '@/modules/admin/attributes/services/attributes';
import { ProductImageGallery } from '../components/ProductImageGallery';
import { productsPath } from '../constants';
import { productQueries } from '../hooks/use-products';
import { inr, productGalleryImages, productSpriteIndex } from '../utils/products';
import '../products.css';

export default function ProductPreviewPage() {
  const { id = '' } = useParams();
  const [skuIndex, setSkuIndex] = useState(0);
  const query = useQuery(productQueries.detail(id));
  const effective = useQuery({
    queryKey: ['admin', 'attributes', 'effective', query.data?.product.categoryId],
    queryFn: ({ signal }) =>
      attributeService.effective(query.data?.product.categoryId ?? '', signal),
    enabled: Boolean(query.data?.product.categoryId),
  });
  if (query.isPending) return <LoadingSkeleton label="Loading product preview" />;
  if (query.isError)
    return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  const { product } = query.data;
  const sku = product.skus[Math.min(skuIndex, Math.max(0, product.skus.length - 1))];
  const galleryImages = productGalleryImages(product);

  return (
    <div className="product-page product-preview-page">
      <PageHeader
        title="Administrative product preview"
        description="Customer-facing presentation preview. This is not the customer website."
      >
        <Button variant="outline" asChild>
          <Link to={productsPath + '/' + id}>
            <ArrowLeft /> Back to product
          </Link>
        </Button>
      </PageHeader>
      <section className="surface product-preview-card">
        <div className="product-preview-gallery-column">
          <ProductImageGallery
            images={galleryImages}
            name={product.name}
            spriteIndex={productSpriteIndex(product)}
            preferredSrc={sku?.image}
          />
        </div>
        <div className="product-preview-information">
          <span className="product-preview-brand">{product.brandName}</span>
          <h2>{product.name}</h2>
          <p className="product-preview-short-description">{product.shortDescription}</p>
          <div className="product-preview-price">
            <strong>{inr(sku?.sellingMinor ?? 0)}</strong>
            {sku && sku.mrpMinor > sku.sellingMinor && <s>{inr(sku.mrpMinor)}</s>}
            {sku && sku.mrpMinor > sku.sellingMinor && (
              <span>{((1 - sku.sellingMinor / sku.mrpMinor) * 100).toFixed(0)}% off</span>
            )}
          </div>
          <p className="product-preview-stock">
            {(sku?.stockQuantity ?? 0) <= 0 && !sku?.backorder ? 'Currently unavailable' : 'In stock'}
            {' · Seller '}{product.sellerStore}
          </p>
          {product.skus.length > 1 && (
            <label className="product-preview-variant">
              Variant
              <select value={skuIndex} onChange={(event) => setSkuIndex(Number(event.target.value))}>
                {product.skus.map((item, index) => (
                  <option key={item.id} value={index}>
                    {Object.entries(item.combination).map(([key, value]) => {
                      const attribute = effective.data?.find((entry) => entry.attribute.id === key);
                      return `${attribute?.attribute.name ?? key}: ${attribute?.values.find((option) => option.id === value)?.label ?? value}`;
                    }).join(' / ') || item.code}
                    {' — '}{inr(item.sellingMinor)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <section className="product-preview-copy">
            <h3>Product details</h3>
            <p>{product.description || 'No product description provided.'}</p>
          </section>
          <section className="product-preview-copy">
            <h3>Specifications</h3>
            {Object.entries(product.attributeValues).length ? (
              <dl className="product-preview-specifications">
                {Object.entries(product.attributeValues).map(([key, value]) => {
                  const attribute = effective.data?.find((entry) => entry.attribute.id === key);
                  const values = effective.data?.flatMap((entry) => entry.values) ?? [];
                  const display = Array.isArray(value)
                    ? value.map((id) => values.find((item) => item.id === id)?.label ?? id).join(', ')
                    : values.find((item) => item.id === value)?.label ?? String(value);
                  return <div key={key}><dt>{attribute?.attribute.name ?? key}</dt><dd>{display}</dd></div>;
                })}
              </dl>
            ) : (
              <p>No specifications provided.</p>
            )}
          </section>
          <section className="product-preview-copy product-preview-policy">
            <h3>Returns and warranty</h3>
            <p>
              Returns: {product.returnEligible ? `${product.returnDays} days` : 'Not eligible'}
              {' · '}Warranty: {product.warranty || product.warrantyDuration || 'Not specified'}
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
