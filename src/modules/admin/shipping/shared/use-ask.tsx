import { useState } from 'react';
import { ActionDialog } from '../../payments/shared/ActionDialog';
import type { Actions } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { asks, type Ask } from './asks';
import { root, type Config, type ShipmentStatus } from './domain';
import { useSend, useShippingConfig } from './service';

/** One confirmation dialog for every shipping command. */
export function useAsk() {
  const [ask, open] = useState<Ask>();
  const send = useSend();
  return {
    ask: open,
    dialog: ask && (
      <ActionDialog
        key={ask.title}
        ask={ask}
        send={send}
        close={() => {
          send.reset();
          open(undefined);
        }}
      />
    ),
  };
}
/** Row menu shared by the lists that show shipments. */
export function useShipmentActions() {
  const { ask, dialog } = useAsk();
  const { data: config } = useShippingConfig();
  const actions = (r: Row, c: Config | undefined = config): Actions => {
    const x = r.context ?? {};
    const id = x.shipment;
    const url = root + 'shipments/' + id;
    const place = String(r.values.City ?? 'Local');
    return {
      'View shipment': url,
      'View order': '/admin/orders/list/' + x.order,
      'View outbound task': !!x.outbound && '/admin/warehouses/outbound/' + x.outbound,
      'Submit draft': !!x.canSubmit && (() => ask(asks.submit(id))),
      'Schedule pickup': !!x.canPickup && root + 'pickups/create?shipments=' + id,
      'Assign delivery': !!x.canAssign && !!c && (() => ask(asks.assign(id, c))),
      'Track shipment': root + 'tracking/' + id,
      'Preview shipping label': url + '?document=Shipping label',
      'Simulate tracking event':
        !!x.canTrack &&
        (() =>
          ask(asks.track({ id, status: x.status as ShipmentStatus, city: place, warehouse: '' }))),
      'Confirm delivery': !!x.canDeliver && url + '?tab=Proof of Delivery',
      'Record failed attempt': !!x.canDeliver && (() => ask(asks.fail(id))),
      'Reschedule delivery': !!x.canReschedule && (() => ask(asks.reschedule(id))),
      'Return to origin': !!x.canReturn && !!c && (() => ask(asks.rto(id, c))),
      'Report exception': !!x.managed && (() => ask(asks.exception(id))),
      'Cancel shipment': !!x.canCancel && (() => ask(asks.cancel(id))),
    };
  };
  return { ask, dialog, actions, config };
}
