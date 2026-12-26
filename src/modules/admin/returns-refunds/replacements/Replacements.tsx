import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import {
  replacementStatuses,
  replacementTransitions,
  root,
  type ReplacementStatus,
} from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Replacements() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Replacements"
      description="Free replacements and variant exchanges. They are not new sales and nothing is charged."
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('replacements', 'Replacement, return, order, customer or SKU')}
        initial={initial}
        filters={{ status: replacementStatuses, warehouse: 'options', from: 'date', to: 'date' }}
        columns
        to={(r) => root + 'replacements/' + r.id}
        actions={(r) => {
          const status = r.context?.replacementStatus as ReplacementStatus;
          const next = replacementTransitions[status];
          return {
            'Allocate stock':
              ['Approved', 'Awaiting Stock'].includes(status) && (() => ask(asks.allocate(r.id))),
            Pick: status === 'Allocated' && (() => ask(asks.pick(r.id))),
            Pack: status === 'Processing' && (() => ask(asks.pack(r.id))),
            Dispatch: status === 'Packed' && root + 'replacements/' + r.id,
            'Confirm delivery': status === 'Dispatched' && (() => ask(asks.delivered(r.id))),
            Complete: status === 'Delivered' && (() => ask(asks.finish(r.id))),
            'Resolve exception': status === 'Exception' && (() => ask(asks.recover(r.id))),
            'Report exception': next.includes('Exception') && (() => ask(asks.hold(r.id))),
            'Cancel replacement':
              next.includes('Cancelled') && (() => ask(asks.cancelReplacement(r.id))),
            'View return': root + 'requests/' + r.context?.return,
            'View outbound task':
              !!r.context?.outbound && '/admin/warehouses/outbound/' + r.context.outbound,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
