import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { AttributeForm } from '../components/attributes/AttributeForm';
import { AttributePage } from '../components/Common';
import { attributeQueries } from '../hooks/use-attributes';

export default function AttributeEditorPage() {
  const { id } = useParams();
  const groups = useQuery(attributeQueries.groups());
  const detail = useQuery({ ...attributeQueries.detail(id ?? ''), enabled: Boolean(id) });
  const failed = groups.isError ? groups : id && detail.isError ? detail : undefined;
  if (failed)
    return (
      <AttributePage title="Attribute editor">
        <ErrorState
          message={failed.error?.message ?? 'Unable to load the editor.'}
          onRetry={() => void failed.refetch()}
        />
      </AttributePage>
    );
  if (!groups.data || (id && !detail.data))
    return <LoadingSkeleton label="Loading attribute editor" />;
  return (
    <AttributeForm
      key={id ?? 'create'}
      groups={groups.data}
      details={id ? detail.data : undefined}
    />
  );
}
