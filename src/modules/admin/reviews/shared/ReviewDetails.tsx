import { useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { ReviewView } from './ReviewView';
import { kindLabel } from './domain';
import { useRecord } from './service';
import { Go } from './UI';

/** One page for every details route. The record decides which sections show. */
export default function ReviewDetails({
  path,
  back,
  label,
}: {
  path: 'reviews' | 'review-reports' | 'review-media' | 'review-replies';
  back: string;
  label: string;
}) {
  const { id = '' } = useParams();
  const q = useRecord(path, id);
  if (!q.data) return <Wait query={q} />;
  const r = q.data.review;
  return (
    <Page
      title={q.data.focus ? q.data.focus.id : r.id}
      description={kindLabel[r.kind] + ' · ' + (r.kind === 'product' ? r.productName : r.store)}
      actions={<Go to={back}>{label}</Go>}
    >
      <ReviewView d={q.data} />
    </Page>
  );
}
