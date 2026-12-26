import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { collectable, pickupStatuses, root, type PickupStatus } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Pickups() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Reverse pickups"
      description="Collections of approved returns, with the partners of Shipping Management. No courier is contacted."
      actions={
        <Go to="requests?status=Awaiting Pickup" variant="default">
          Returns awaiting pickup
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('pickups', 'Pickup, return, order, AWB or customer')}
        initial={initial}
        filters={{
          status: pickupStatuses,
          partner: 'options',
          warehouse: 'options',
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'reverse-pickups/' + r.id}
        actions={(r) => {
          const status = r.context?.pickupStatus as PickupStatus;
          const open = collectable.includes(status);
          return {
            'Assign collector': open && (() => ask(asks.assign(r.id, ''))),
            'Confirm collection': open && root + 'reverse-pickups/' + r.id,
            Reschedule: (open || status === 'Failed') && (() => ask(asks.schedule(r.id))),
            'Record failed visit': open && (() => ask(asks.fail(r.id))),
            'Mark in transit':
              status === 'Picked Up' && (() => ask(asks.track(r.id, 'In Transit'))),
            'Confirm arrival': status === 'In Transit' && (() => ask(asks.track(r.id, 'Arrived'))),
            'Receive at warehouse': status === 'Arrived' && root + 'reverse-pickups/' + r.id,
            'Cancel pickup': (open || status === 'Failed') && (() => ask(asks.cancelPickup(r.id))),
            'View return': root + 'requests/' + r.context?.return,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
