import { EntryList } from '../shared/components/Listing';
import { collectionTypes } from '../shared/types/domain';

export default function FeaturedProducts() {
  return (
    <EntryList
      kind="product-collection"
      section="featured-products"
      title="Featured products"
      description="Product collections for storefront sections. Prices, stock and ratings are resolved from the catalogue when the section is shown."
      placeholder="Collection name or type"
      noun="product collection"
      details={false}
      filters={{ type: collectionTypes }}
    />
  );
}
