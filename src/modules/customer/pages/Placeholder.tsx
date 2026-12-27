import { PageHeader } from '../components/common';
import { EmptyState } from '../components/feedback';
export default function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState message={title + ' is coming soon.'} />
    </>
  );
}
