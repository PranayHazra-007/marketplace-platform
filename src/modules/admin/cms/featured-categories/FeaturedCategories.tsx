import { EntryList } from '../shared/components/Listing';

export default function FeaturedCategories() {
  return (
    <EntryList
      kind="category-collection"
      section="featured-categories"
      title="Featured categories"
      description="Collections of existing categories for the homepage and pages. Names, images and links come from Category Management."
      placeholder="Collection name"
      noun="category collection"
      details={false}
    />
  );
}
