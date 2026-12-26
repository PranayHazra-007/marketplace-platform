import { EntryList } from '../shared/components/Listing';
import { pageTypes } from '../shared/types/domain';

export default function Pages() {
  return (
    <EntryList
      kind="page"
      section="pages"
      title="Pages"
      description="Static pages such as About, FAQ and policies. Sample legal text is demonstration content and needs review before production."
      placeholder="Title or slug"
      noun="page"
      filters={{ type: pageTypes }}
    />
  );
}
