import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { activeAssignment } from '../shared/domain';
import { useRecord, useShippingConfig } from '../shared/service';
import { Go, History } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function AssignmentDetails() {
  const { id = '' } = useParams();
  const q = useRecord('delivery-assignments', id);
  const { data: config } = useShippingConfig();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { assignment: a, activity } = q.data;
  return (
    <Page
      title={a.id}
      description={a.type + ' · ' + a.assignee}
      actions={<Go to="assignments">All assignments</Go>}
    >
      <Panel title="Assignment">
        <div className="cu-line">{badge(a.status)}</div>
        <Facts
          data={{
            Shipment: a.shipmentId,
            Assignee: a.assignee,
            'Assigned by': a.by,
            Assigned: when(a.createdAt),
            'Expected delivery': a.expected,
            Accepted: a.acceptedAt && when(a.acceptedAt),
            Completed: a.completedAt && when(a.completedAt),
          }}
        />
        <div className="cu-line">
          <Go to={'shipments/' + a.shipmentId}>Shipment</Go>
          {['Assigned', 'Reassigned'].includes(a.status) && (
            <Button permission="shipping.update" onClick={() => ask(asks.accept(a.id))}>Accept</Button>
          )}
          {activeAssignment(a) && config && (
            <>
              <Button permission="shipping.assign" variant="outline" onClick={() => ask(asks.reassign(a.id, config))}>
                Reassign
              </Button>
              <Button variant="destructive" onClick={() => ask(asks.unassign(a.id))}>
                Cancel assignment
              </Button>
            </>
          )}
        </div>
      </Panel>
      <Panel title="Assignee history">
        <Records
          columns={['From', 'To', 'Reason', 'Date']}
          empty="This delivery was never reassigned."
          rows={a.history.map((h) => ({ id: h.at, cells: [h.from, h.to, h.reason, when(h.at)] }))}
        />
      </Panel>
      <History rows={activity} />
      {dialog}
    </Page>
  );
}
