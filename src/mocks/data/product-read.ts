type StoredSku = { id?: string; productId?: string; combination?: Record<string, string> };
type StoredProduct = {
  id?: string;
  updatedAt?: string;
  name?: string;
  categoryId?: string;
  brandId?: string | null;
  sellerId?: string | null;
  publication?: string;
  skuIds?: string[];
  attributeValues?: Record<string, string | number | boolean | string[]>;
};
type ProductState = { products?: StoredProduct[]; skus?: StoredSku[] };
export function readPersistedProductRecords(): StoredProduct[] | undefined {
  try {
    const raw = localStorage.getItem('commerce-admin-products-v1');
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as ProductState;
    return Array.isArray(parsed.products) ? parsed.products : undefined;
  } catch {
    return undefined;
  }
}
export function productAttributeReferences(id: string) {
  const state = readPersistedProductRecords();
  if (!state) return undefined;
  const skus: StoredSku[] = (() => {
    try {
      return (
        (JSON.parse(localStorage.getItem('commerce-admin-products-v1') ?? '{}') as ProductState)
          .skus ?? []
      );
    } catch {
      return [];
    }
  })();
  const values: { sku: string; attributeId: string; valueIds: string[] }[] = [];
  for (const product of state) {
    const productValue = product.attributeValues?.[id];
    if (productValue !== undefined)
      values.push({
        sku: product.id ?? '',
        attributeId: id,
        valueIds: Array.isArray(productValue)
          ? productValue
          : typeof productValue === 'string'
            ? [productValue]
            : [],
      });
    for (const skuId of product.skuIds ?? []) {
      const sku = skus.find((entry) => entry.id === skuId);
      const valueId = sku?.combination?.[id];
      if (valueId) values.push({ sku: skuId, attributeId: id, valueIds: [valueId] });
    }
  }
  return values;
}
export function productRepositoryRevision() {
  try {
    const parsed = JSON.parse(
      localStorage.getItem('commerce-admin-products-v1') ?? '{}',
    ) as ProductState;
    return (parsed.products ?? []).map((item) => item.id + ':' + item.updatedAt).join('|');
  } catch {
    return '';
  }
}
