import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { asks } from '../shared/asks';
import { useRecord } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';
import { AdjustmentList } from './AdjustmentList';

export default function AdjustmentDetails() {
  const { id = '' } = useParams();
  const q = useRecord('seller-return-adjustments', id);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { adjustments, request: r } = q.data;
  const a = adjustments.find((x) => x.id === id);
  if (!a) return <Panel title="Adjustment not found">Open it from the list again.</Panel>;
  const corrected = adjustments.find((x) => x.reverses === id);
  return (
    <Page
      title={a.id}
      description={a.type}
      actions={<Go to="seller-adjustments">All seller adjustments</Go>}
    >
      <Panel title="Adjustment">
        <div className="cu-line">{badge(a.status)}</div>
        <Facts
          data={{
            Seller: a.store,
            'Seller order': a.sellerOrderId,
            Return: a.returnId,
            'Refund request': a.requirementId || 'None',
            'Seller effect': money(a.amount),
            'Platform effect': money(a.platform),
            'Commission rule': a.rule,
            Settlement: a.settlement,
            Reason: a.reason,
            Corrects: a.reverses || 'Nothing',
            'Corrected by': corrected?.id ?? 'Nothing',
            By: a.by,
            Date: when(a.createdAt),
          }}
        />
        <div className="cu-line">
          {!a.reverses && !corrected && (
            <Button permission="returns.manage" variant="destructive" onClick={() => ask(asks.correct(r.id, a.id))}>
              Post correction
            </Button>
          )}
          <Button permission="returns.manage" variant="outline" onClick={() => ask(asks.adjust(r.id))}>
            Post another adjustment
          </Button>
          <Go to={'requests/' + r.id}>Return</Go>
          <Go to={'/admin/sellers/list/' + a.sellerId}>Seller</Go>
        </div>
      </Panel>
      <AdjustmentList rows={adjustments} title={'All adjustments of ' + r.id} />
      {dialog}
    </Page>
  );
}
