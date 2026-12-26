import { useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { useRecord } from '../shared/service';
import { Go, Summary } from '../shared/UI';
import { DispositionPanel, InspectionPanel } from './InspectionPanel';

export default function InspectionDetails() {
  const { id = '' } = useParams();
  const q = useRecord('return-inspections', id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Page
      title={id}
      description={'Quality inspection of ' + d.request.id}
      actions={<Go to="inspections">All inspections</Go>}
    >
      <InspectionPanel detail={d} />
      {d.inspection?.completedAt && <DispositionPanel detail={d} />}
      <Summary r={d.request} estimate={d.estimate} />
    </Page>
  );
}
