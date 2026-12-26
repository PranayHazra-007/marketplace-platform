import { useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { useRecord } from '../shared/service';
import { EligibilityPanel, Go, Summary } from '../shared/UI';
import { ApprovalPanel, EvidencePanel } from './ApprovalPanel';

export default function ApprovalDetails() {
  const { id = '' } = useParams();
  const q = useRecord('returns', id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Page
      title={'Review ' + d.request.id}
      description={d.request.reason + ' · ' + d.request.resolution}
      actions={<Go to="approvals">All approvals</Go>}
    >
      <Summary r={d.request} estimate={d.estimate} />
      <ApprovalPanel detail={d} />
      <EvidencePanel detail={d} />
      {d.request.eligibility && <EligibilityPanel result={d.request.eligibility} />}
    </Page>
  );
}
