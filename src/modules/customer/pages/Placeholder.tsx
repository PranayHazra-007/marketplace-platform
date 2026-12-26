import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/common';
import { EmptyState } from '../components/feedback';
export default function Placeholder({ title }: { title: string }) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        message={
          title === 'Search'
            ? 'Search preview for “' + (params.get('q') ?? '') + '”. Product search is coming soon.'
            : title + ' is coming soon.'
        }
      />
    </>
  );
}
