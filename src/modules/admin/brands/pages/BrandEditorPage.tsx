import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { queryCategories } from '@/modules/admin/categories/hooks/use-categories';
import { BrandForm } from '../components/BrandForm';
import { queryBrands } from '../hooks/use-brands';

export default function BrandEditorPage() {
  const { id } = useParams();
  const categories = useQuery(queryCategories.tree());
  const brand = useQuery({ ...queryBrands.detail(id ?? ''), enabled: Boolean(id) });
  if (categories.isError)
    return (
      <div className="surface">
        <ErrorState message={categories.error.message} onRetry={() => void categories.refetch()} />
      </div>
    );
  if (id && brand.isError)
    return (
      <div className="surface">
        <ErrorState message={brand.error.message} onRetry={() => void brand.refetch()} />
      </div>
    );
  if (!categories.data || (id && !brand.data))
    return <LoadingSkeleton label="Loading brand form" />;
  return (
    <BrandForm
      key={id ?? 'new-brand'}
      categories={categories.data}
      brand={id ? brand.data : undefined}
    />
  );
}
