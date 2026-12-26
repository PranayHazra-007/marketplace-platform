import { useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { useRecord } from '../shared/service';
import { Go, History, Summary } from '../shared/UI';
import { ReplacementPanel } from './ReplacementPanel';

export default function ReplacementDetails() {
  const { id = '' } = useParams();
  const q = useRecord('replacements', id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Page
      title={id}
      description={'Replacement for ' + d.request.id}
      actions={<Go to="replacements">All replacements</Go>}
    >
      <ReplacementPanel detail={d} only={id} />
      <Summary r={d.request} estimate={d.estimate} />
      <History rows={d.activity.filter((a) => a.reference === id)} />
    </Page>
  );
}
