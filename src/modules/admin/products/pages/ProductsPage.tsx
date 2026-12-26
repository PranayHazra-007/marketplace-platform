import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Download,
  LayoutGrid,
  Plus,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { sellerOptions } from '@/mocks/data/sellers';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { SearchInput } from '@/components/forms/SearchInput';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { categoryService } from '@/modules/admin/categories/services/categories';
import { brandService } from '@/modules/admin/brands/services/brands';
import { usePreferences } from '@/stores/preferences';
import { productsPath } from '../constants';
import {
  productQueries,
  productsKey,
  useDuplicateProduct,
  useProductAction,
  useProductBulk,
} from '../hooks/use-products';
import type { ProductAction, ProductFilters } from '../types';
import {
  downloadCsv,
  initialProductFilters,
  productPrice,
  productSpriteIndex,
  statusLabel,
} from '../utils/products';
import { productService } from '../services/products';
import { ProductImage } from '../components/ProductImage';
import { ProductActionsMenu } from '../components/ProductActionsMenu';
import '../products.css';

const columns: { label: string; sort?: ProductFilters['sort'] }[] = [
  { label: 'Product', sort: 'name' },
  { label: 'Code / SKU', sort: 'code' },
  { label: 'Category', sort: 'category' },
  { label: 'Brand', sort: 'brand' },
  { label: 'Seller', sort: 'seller' },
  { label: 'Type', sort: 'type' },
  { label: 'Price range', sort: 'price' },
  { label: 'Stock', sort: 'stock' },
  { label: 'Approval', sort: 'approval' },
  { label: 'Publication', sort: 'publication' },
  { label: 'Featured', sort: 'featured' },
  { label: 'Updated', sort: 'updatedAt' },
  { label: 'Actions' },
];

const tabs: [string, string, Partial<ProductFilters>][] = [
  ['All products', '', {}],
  ['Drafts', 'draft', { publication: 'draft' }],
  ['Approvals', 'approvals', { approval: 'pending-review' }],
  ['Published', 'published', { publication: 'published' }],
  ['Rejected', 'rejected', { approval: 'rejected' }],
  ['Archived', 'archived', { publication: 'archived' }],
];
const metricItems = [
  ['total', 'Total products'],
  ['published', 'Published'],
  ['draft', 'Drafts'],
  ['pending', 'Pending review'],
  ['rejected', 'Rejected'],
  ['outOfStock', 'Out of stock'],
  ['lowStock', 'Low stock'],
  ['featured', 'Featured'],
] as const;
export default function ProductsPage() {
  const client = useQueryClient();
  const view = usePreferences((s) => s.productView ?? 'table');
  const setProductView = usePreferences((s) => s.setProductView);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('status') ?? '';
  const [filters, setFilters] = useState<ProductFilters>({
    ...initialProductFilters,
    ...(tabs.find((tab) => tab[1] === activeTab)?.[2] ?? {}),
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const summary = useQuery(productQueries.summary());
  const list = useQuery(productQueries.list(filters));
  const categories = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: ({ signal }) => categoryService.tree(signal),
  });
  const brands = useQuery({
    queryKey: ['admin', 'brands', 'all-for-products'],
    queryFn: ({ signal }) =>
      brandService.list(
        {
          search: '',
          status: 'all',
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
  const action = useProductAction();
  const bulk = useProductBulk();
  const duplicate = useDuplicateProduct();
  const set = (key: keyof ProductFilters, value: string) =>
    setFilters((old) => ({ ...old, [key]: value, page: 1 }));
  async function refresh() {
    setRefreshing(true);
    try {
      await client.refetchQueries(
        { queryKey: productsKey, type: 'active' },
        { throwOnError: true },
      );
      toast.success('Products refreshed');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Refresh failed.');
    } finally {
      setRefreshing(false);
    }
  }
  async function exportCsv(selectedOnly = false) {
    try {
      const result = selectedOnly
        ? (list.data?.items.filter((item) => selected.includes(item.id)) ?? [])
        : await productService.export(filters);
      const rows = result.flatMap((product) =>
        product.skus.map((sku) => [
          product.name,
          product.code,
          product.slug,
          product.categoryName,
          product.brandName,
          product.sellerStore,
          product.type,
          product.publication,
          product.approval,
          sku.code,
          sku.barcode,
          sku.mrpMinor / 100,
          sku.sellingMinor / 100,
          product.totalStock,
        ]),
      );
      downloadCsv(
        selectedOnly ? 'selected-products.csv' : 'filtered-products.csv',
        [
          'Name',
          'Code',
          'Slug',
          'Category',
          'Brand',
          'Seller',
          'Type',
          'Publication',
          'Approval',
          'SKU',
          'Barcode',
          'MRP INR',
          'Selling INR',
          'Product stock',
        ],
        rows,
      );
      toast.success('Product export downloaded');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed.');
    }
  }
  async function perform(id: string, next: ProductAction) {
    if (
      ['delete', 'archive', 'publish', 'unpublish'].includes(next) &&
      !window.confirm('Confirm ' + next + ' for this product?')
    )
      return;
    let reason = '';
    if (next === 'reject' || next === 'request-changes') {
      reason = window.prompt('Enter the review reason:') ?? '';
      if (!reason.trim()) return;
    }
    try {
      await action.mutateAsync({ id, action: next, reason });
    } catch {
      /* error toast from mutation */
    }
  }
  async function bulkDo(next: ProductAction) {
    if (!selected.length) return;
    if (!window.confirm('Apply ' + next + ' to ' + selected.length + ' selected products?')) return;
    try {
      await bulk.mutateAsync({ ids: selected, action: next });
      setSelected([]);
    } catch {
      /* error toast from mutation */
    }
  }
  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / filters.pageSize));
  const tabCounts = useMemo(() => ({ approvals: summary.data?.pending ?? 0 }), [summary.data]);
  return (
    <div className="product-page">
      <PageHeader
        title="Products"
        description="Manage marketplace catalog records, purchasable SKUs, and product review status."
      >
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh products"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw className={refreshing ? 'spin' : undefined} />
        </Button>
        <Button permission="catalog.products.export" variant="outline" onClick={() => void exportCsv()}>
          <Download /> Export CSV
        </Button>
        <Button asChild>
          <Link to={productsPath + '/import'}>Import / Export</Link>
        </Button>
        <Button asChild>
          <Link to={productsPath + '/create'}>
            <Plus /> Add product
          </Link>
        </Button>
      </PageHeader>
      <section className="product-metrics" aria-label="Product summary">
        {metricItems.map(([key, label]) => (
          <article className="surface product-stat" key={key}>
            {summary.data ? (
              <>
                <h2>{label}</h2>
                <strong>{summary.data[key]}</strong>
              </>
            ) : summary.isError ? (
              <span>Unavailable</span>
            ) : (
              <LoadingSkeleton label={'Loading ' + label} />
            )}
          </article>
        ))}
      </section>
      <section className="surface dashboard-panel">
        <div className="product-detail-tabs" role="tablist" aria-label="Product sections">
          {tabs.map(([label, value]) => (
            <Button
              key={label}
              size="sm"
              variant={activeTab === value ? 'default' : 'outline'}
              aria-selected={activeTab === value}
              role="tab"
              onClick={() => {
                setSearchParams(value ? { status: value } : {});
                setFilters({
                  ...initialProductFilters,
                  ...(tabs.find((tab) => tab[1] === value)?.[2] ?? {}),
                });
                setSelected([]);
              }}
            >
              {label}
              {value === 'approvals' ? ' (' + tabCounts.approvals + ')' : ''}
            </Button>
          ))}
        </div>
        <div className="product-toolbar">
          <SearchInput
            aria-label="Search products"
            placeholder="Search product, SKU, code, or slug…"
            value={filters.search}
            onChange={(event) => set('search', event.target.value)}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setFilters((old) => ({ ...old, direction: old.direction === 'asc' ? 'desc' : 'asc' }))
            }
          >
            <ArrowDownUp /> {filters.direction === 'asc' ? 'Ascending' : 'Descending'}
          </Button>
          <FilterDropdown
            aria-label="Sort products by"
            value={filters.sort}
            onChange={(event) => set('sort', event.target.value)}
          >
            <option value="updatedAt">Recently updated</option>
            <option value="name">Product name</option>
            <option value="code">Product code</option>
            <option value="category">Category</option>
            <option value="brand">Brand</option>
            <option value="seller">Seller</option>
            <option value="price">Selling price</option>
            <option value="stock">Stock quantity</option>
            <option value="publication">Publication status</option>
          </FilterDropdown>
          <Button
            size="sm"
            variant={view === 'table' ? 'default' : 'outline'}
            onClick={() => setProductView?.('table')}
            aria-pressed={view === 'table'}
          >
            <Table2 /> Table
          </Button>
          <Button
            size="sm"
            variant={view === 'grid' ? 'default' : 'outline'}
            onClick={() => setProductView?.('grid')}
            aria-pressed={view === 'grid'}
          >
            <LayoutGrid /> Grid
          </Button>
        </div>
        <div className="product-filters">
          <FilterDropdown
            aria-label="Category filter"
            value={filters.category}
            onChange={(e) => set('category', e.target.value)}
          >
            <option value="">All categories</option>
            {categories.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.path.map((part) => part.name).join(' / ')}
              </option>
            ))}
          </FilterDropdown>
          <FilterDropdown
            aria-label="Brand filter"
            value={filters.brand}
            onChange={(e) => set('brand', e.target.value)}
          >
            <option value="">All brands</option>
            {brands.data?.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </FilterDropdown>
          <FilterDropdown
            aria-label="Seller filter"
            value={filters.seller}
            onChange={(e) => set('seller', e.target.value)}
          >
            <option value="">All sellers</option>
            <option value="platform">Platform-owned</option>
            {sellerOptions().map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.store}
              </option>
            ))}
          </FilterDropdown>
          <FilterDropdown
            aria-label="Product type filter"
            value={filters.type}
            onChange={(e) => set('type', e.target.value)}
          >
            <option value="all">All types</option>
            <option value="simple">Simple</option>
            <option value="variable">Variable</option>
          </FilterDropdown>
          <FilterDropdown
            aria-label="Approval status filter"
            value={filters.approval}
            onChange={(e) => set('approval', e.target.value)}
          >
            <option value="all">All approval states</option>
            {['not-submitted', 'pending-review', 'under-review', 'approved', 'rejected'].map(
              (value) => (
                <option key={value} value={value}>
                  {statusLabel(value)}
                </option>
              ),
            )}
          </FilterDropdown>
          <FilterDropdown
            aria-label="Stock status filter"
            value={filters.stock}
            onChange={(e) => set('stock', e.target.value)}
          >
            <option value="all">All stock</option>
            <option value="in-stock">In stock</option>
            <option value="low-stock">Low stock</option>
            <option value="out-of-stock">Out of stock</option>
          </FilterDropdown>
          <FilterDropdown
            aria-label="Publication filter"
            value={filters.publication}
            onChange={(e) => set('publication', e.target.value)}
          >
            <option value="all">All publication states</option>
            {['draft', 'published', 'unpublished', 'archived'].map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </FilterDropdown>
          <FilterDropdown
            aria-label="Featured filter"
            value={filters.featured}
            onChange={(e) => set('featured', e.target.value)}
          >
            <option value="all">Featured: any</option>
            <option value="yes">Featured</option>
            <option value="no">Not featured</option>
          </FilterDropdown>
          <input
            aria-label="Minimum price INR"
            placeholder="Min ₹"
            type="number"
            min="0"
            value={filters.minPrice}
            onChange={(e) => set('minPrice', e.target.value)}
          />
          <input
            aria-label="Maximum price INR"
            placeholder="Max ₹"
            type="number"
            min="0"
            value={filters.maxPrice}
            onChange={(e) => set('maxPrice', e.target.value)}
          />
          <input
            aria-label="Updated from"
            type="date"
            value={filters.updatedFrom}
            onChange={(e) => set('updatedFrom', e.target.value)}
          />
          <input
            aria-label="Updated through"
            type="date"
            value={filters.updatedTo}
            onChange={(e) => set('updatedTo', e.target.value)}
          />
        </div>
        {selected.length > 0 && (
          <div className="product-toolbar">
            <strong>{selected.length} selected</strong>
            <Button permission="catalog.products.export" size="sm" variant="outline" onClick={() => void exportCsv(true)}>
              <Download /> Export selected
            </Button>
            {(
              [
                'submit',
                'approve',
                'publish',
                'unpublish',
                'feature',
                'unfeature',
                'archive',
                'delete',
              ] as ProductAction[]
            ).map((item) => (
              <Button
                key={item}
                size="sm"
                variant="outline"
                disabled={bulk.isPending}
                onClick={() => void bulkDo(item)}
              >
                {statusLabel(item)}
              </Button>
            ))}
          </div>
        )}
        {list.isError ? (
          <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
        ) : list.isPending ? (
          <LoadingSkeleton label="Loading products" />
        ) : !list.data?.items.length ? (
          <EmptyState
            title="No products found"
            description="Adjust filters or add a product to this catalog."
          />
        ) : view === 'grid' ? (
          <div className="product-grid">
            {list.data.items.map((product) => (
              <article className="surface product-card" key={product.id}>
                <Link
                  className="product-card-image-link"
                  aria-label={'View ' + product.name}
                  to={productsPath + '/' + product.id}
                >
                  <ProductImage
                    className="product-card-placeholder"
                    src={product.media[0]?.src}
                    alt={product.media[0]?.alt || product.name}
                    spriteIndex={productSpriteIndex(product)}
                  />
                </Link>
                <h3>
                  <Link className="product-name-link" to={productsPath + '/' + product.id}>
                    {product.name}
                  </Link>
                </h3>
                <p>
                  {product.categoryName} · {product.brandName}
                </p>
                <p>
                  {product.sellerStore} · {productPrice(product)}
                </p>
                <p>
                  <StatusBadge status={statusLabel(product.stockStatus)} />{' '}
                  <StatusBadge status={statusLabel(product.approval)} />{' '}
                  <StatusBadge status={statusLabel(product.publication)} />
                  {product.featured && <StatusBadge status="Featured" />}
                </p>
                <p>
                  {product.variantCount} SKU{product.variantCount === 1 ? '' : 's'} ·{' '}
                  {product.totalStock} in stock
                </p>
                <div className="product-card-actions">
                  <ProductActionsMenu
                    product={product}
                    onAction={(next) => void perform(product.id, next)}
                    onDuplicate={() => void duplicate.mutateAsync(product.id)}
                  />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>
                    <input
                      aria-label="Select page"
                      type="checkbox"
                      checked={list.data.items.every((item) => selected.includes(item.id))}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...new Set([...selected, ...list.data.items.map((item) => item.id)])]
                            : selected.filter(
                                (id) => !list.data.items.some((item) => item.id === id),
                              ),
                        )
                      }
                    />
                  </th>
                  {columns.map(({ label, sort }) => (
                    <th
                      key={label}
                      aria-sort={
                        sort === filters.sort
                          ? filters.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      {sort ? (
                        <button
                          type="button"
                          className="product-column-sort"
                          onClick={() =>
                            setFilters((old) => ({
                              ...old,
                              sort,
                              direction:
                                old.sort === sort && old.direction === 'asc' ? 'desc' : 'asc',
                              page: 1,
                            }))
                          }
                        >
                          {label}
                          {sort === filters.sort ? (
                            filters.direction === 'asc' ? <ArrowUp /> : <ArrowDown />
                          ) : (
                            <ArrowDownUp />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <input
                        aria-label={'Select ' + product.name}
                        type="checkbox"
                        checked={selected.includes(product.id)}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...selected, product.id]
                              : selected.filter((id) => id !== product.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <div className="product-identity">
                        <Link
                          className="product-image-link"
                          aria-label={'View ' + product.name}
                          to={productsPath + '/' + product.id}
                        >
                          <ProductImage
                            className="product-thumb"
                            src={product.media[0]?.src}
                            alt={product.media[0]?.alt || product.name}
                            spriteIndex={productSpriteIndex(product)}
                          />
                        </Link>
                        <span className="product-identity-text">
                          <Link className="product-name-link" to={productsPath + '/' + product.id}>
                            <strong>{product.name}</strong>
                          </Link>
                          <small>{product.slug}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {product.code}
                      <small>{product.skus.map((sku) => sku.code).join(', ')}</small>
                    </td>
                    <td>{product.categoryName}</td>
                    <td>{product.brandName}</td>
                    <td>{product.sellerStore}</td>
                    <td>{statusLabel(product.type)}</td>
                    <td>{productPrice(product)}</td>
                    <td>
                      {product.totalStock}
                      <br />
                      <StatusBadge status={statusLabel(product.stockStatus)} />
                    </td>
                    <td>
                      <StatusBadge status={statusLabel(product.approval)} />
                    </td>
                    <td>
                      <StatusBadge status={statusLabel(product.publication)} />
                    </td>
                    <td>{product.featured ? 'Featured' : '—'}</td>
                    <td>{new Date(product.updatedAt).toLocaleDateString('en-IN')}</td>
                    <td>
                      <ProductActionsMenu
                        product={product}
                        onAction={(next) => void perform(product.id, next)}
                        onDuplicate={() => void duplicate.mutateAsync(product.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="product-toolbar product-pagination">
          <span>
            {list.data?.total ?? 0} products · page {filters.page} of {totalPages}
          </span>
          <div>
            <Button
              size="sm"
              variant="outline"
              disabled={filters.page <= 1}
              onClick={() => setFilters((old) => ({ ...old, page: old.page - 1 }))}
            >
              Previous
            </Button>{' '}
            <Button
              size="sm"
              variant="outline"
              disabled={filters.page >= totalPages}
              onClick={() => setFilters((old) => ({ ...old, page: old.page + 1 }))}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
