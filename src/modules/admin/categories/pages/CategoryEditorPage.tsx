import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { CategoryForm } from '../components/CategoryForm';
import { queryCategories } from '../hooks/use-categories';

export default function CategoryEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const parentId = params.get('parent');
  const tree = useQuery(queryCategories.tree());
  const details = useQuery({ ...queryCategories.details(id ?? ''), enabled: Boolean(id) });

  if (tree.isError)
    return (
      <section className="surface">
        <ErrorState message={tree.error.message} onRetry={() => void tree.refetch()} />
      </section>
    );
  if (id && details.isError)
    return (
      <section className="surface">
        <ErrorState message={details.error.message} onRetry={() => void details.refetch()} />
      </section>
    );
  if (!tree.data || (id && !details.data)) return <LoadingSkeleton label="Loading category form" />;
  return (
    <CategoryForm
      key={id ?? parentId ?? 'root'}
      categories={tree.data}
      category={id ? details.data?.category : undefined}
      parentId={parentId}
    />
  );
}
