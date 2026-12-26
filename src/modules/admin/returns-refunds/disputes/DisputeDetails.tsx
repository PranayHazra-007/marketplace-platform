import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { disputeTransitions, severities, type Dispute, type Evidence } from '../shared/domain';
import { useRecord, useSend } from '../shared/service';
import { EvidenceInput, EvidenceList, Go, History, Notes, Summary } from '../shared/UI';

export default function DisputeDetails() {
  const { id = '' } = useParams();
  const q = useRecord('return-disputes', id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  const x = d.disputes.find((r) => r.id === id);
  if (!x) return <Panel title="Dispute not found">Open it from the list again.</Panel>;
  return (
    <Page title={x.id} description={x.type} actions={<Go to="disputes">All return disputes</Go>}>
      <Panel title="Dispute">
        <div className="cu-line">
          {badge(x.status)}
          {badge(x.severity)}
        </div>
        <Facts
          data={{
            Return: x.returnId,
            Order: x.orderId,
            Customer: x.customer,
            Seller: x.store,
            Reviewer: x.reviewer || 'Not assigned',
            Description: x.description,
            Resolution: x.resolution || 'Not resolved',
            Created: when(x.createdAt),
            Resolved: x.resolvedAt && when(x.resolvedAt),
          }}
        />
        <EvidenceList list={x.evidence} />
        <div className="cu-line">
          <Go to={'requests/' + x.returnId}>Return</Go>
          {d.refund && <Go to={'refund-requests/' + d.refund.refund.id}>Refund request</Go>}
          {d.can.reopen && <Go to={'approvals/' + x.returnId}>Reopen the return review</Go>}
        </div>
      </Panel>
      {x.status !== 'Closed' && <Update key={x.updatedAt} dispute={x} />}
      <Notes rows={x.notes} />
      <Summary r={d.request} estimate={d.estimate} />
      <History rows={d.activity.filter((a) => a.reference === id)} />
    </Page>
  );
}
function Update({ dispute: x }: { dispute: Dispute }) {
  const [form, set] = useState({
    status: x.status as string,
    severity: x.severity as string,
    reviewer: x.reviewer || 'Super Admin',
    note: '',
    resolution: x.resolution,
  });
  const [evidence, attach] = useState<Evidence[]>([]);
  const send = useSend();
  return (
    <Panel title="Update dispute">
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate({
            action: 'updateDispute',
            id: x.id,
            ...form,
            status: form.status as Dispute['status'],
            severity: form.severity as Dispute['severity'],
            evidence,
          });
        }}
      >
        <Fields
          data={form}
          set={set}
          keys={['status', 'severity', 'reviewer', 'note', 'resolution']}
          choices={{ status: [x.status, ...disputeTransitions[x.status]], severity: severities }}
        />
        <EvidenceInput value={evidence} set={attach} />
        <p>
          Resolved disputes need resolution notes. A refund or a stock change is a separate action
          on the return.
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            Save update
          </Button>
        </div>
      </form>
    </Panel>
  );
}
