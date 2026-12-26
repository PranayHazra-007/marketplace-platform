import { useParams } from 'react-router-dom';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { AdjustmentList } from '../seller-adjustments/AdjustmentList';
import { asks } from '../shared/asks';
import { useRecord } from '../shared/service';
import { Go, Items, Notes } from '../shared/UI';
import { useAsk } from '../shared/use-ask';
import { RefundPanel } from './RefundPanel';

export default function RefundDetails() {
  const { id = '' } = useParams();
  const q = useRecord('refund-requirements', id);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Page
      title={d.refund.id}
      description={d.refund.kind + ' · ' + d.refund.orderId}
      actions={<Go to="refund-requests">All refund requests</Go>}
    >
      <RefundPanel detail={d} />
      {d.returned && (
        <>
          <Panel title="Returned items">
            <Items items={d.returned.items} />
          </Panel>
          <AdjustmentList rows={d.adjustments} />
        </>
      )}
      <Notes
        rows={d.refund.notes}
        add={d.editable ? () => ask(asks.refundNote(d.refund.id)) : undefined}
      />
      {dialog}
    </Page>
  );
}
