import { EntryDetails } from '../shared/components/EntryDetails';
import { authors, type Article } from '../shared/types/domain';
import { readingMinutes } from '../shared/utils/rich';

export default function ArticleDetails() {
  return (
    <EntryDetails
      kind="article"
      facts={(d) => {
        const a = d.entry.draft as Article;
        return {
          Title: a.title,
          Slug: '/blog/' + a.slug,
          Author: authors.find((x) => x.id === a.authorId)?.name ?? '—',
          Excerpt: a.excerpt || '—',
          Tags: a.tags.join(', ') || '—',
          'Reading time': readingMinutes(a.blocks) + ' min',
          Blocks: a.blocks.length,
          'Related products': a.relatedProductIds.length,
          'Related articles': a.relatedArticleIds.length,
        };
      }}
    />
  );
}
