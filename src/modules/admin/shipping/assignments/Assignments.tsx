import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Table } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { assignmentStatuses, root } from '../shared/domain';
import { shippingSource } from '../shared/service';
import { Go } from '../shared/UI';
import { useShipmentActions } from '../shared/use-ask';

export default function Assignments() {
  const [params] = useSearchParams();
  const { ask, dialog, actions, config } = useShipmentActions();
  return (
    <Page
      title="Delivery assignments"
      description="Agents are mock records until Delivery Agent Management exists."
      actions={
        <Go to="assignments/create" variant="default">
          Assign delivery
        </Go>
      }
    >
      <Panel title="Agent workload">
        <Records
          columns={['Agent', 'Status', 'Active deliveries', 'Limit', 'Zones']}
          rows={(config?.agents ?? []).map((a) => ({
            id: a.id,
            cells: [
              a.name,
              badge(a.status),
              a.active,
              config!.settings.maximumActive,
              config!.zones
                .filter((z) => a.zoneIds.includes(z.id))
                .map((z) => z.name)
                .join(', ') || 'All zones',
            ],
          }))}
        />
      </Panel>
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('assignments', 'Shipment, order, customer or SKU')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          state: assignmentStatuses,
          agent: 'options',
          partner: 'options',
        }}
        to={(r) =>
          root +
          (r.id.startsWith('new-') ? 'shipments/' + r.context?.shipment : 'assignments/' + r.id)
        }
        actions={(r) => {
          const x = r.context ?? {};
          // Commands apply to the current assignment, not to an earlier one in the history.
          const current = x.assignment === r.id;
          return {
            Accept:
              current &&
              ['Assigned', 'Reassigned'].includes(x.assignmentStatus) &&
              (() => ask(asks.accept(r.id))),
            Reassign: current && !!config && (() => ask(asks.reassign(r.id, config))),
            'Cancel assignment': current && (() => ask(asks.unassign(r.id))),
            ...actions(r),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
