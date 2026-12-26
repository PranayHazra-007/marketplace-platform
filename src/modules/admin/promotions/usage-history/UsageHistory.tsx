import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import { recent } from '../../payments/shared/format';
import { redemptionStatuses, root, fundingSources } from '../shared/domain';
import { asks } from '../shared/asks';
import { promotionSource } from '../shared/service';
import { useAsk } from '../shared/use-ask';

export default function UsageHistory() {
  const [params] = useSearchParams();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Usage history"
      description="Every reservation and redemption. Redemptions come from real mock orders, so they always match the order records."
      actions={
        <Button permission="promotions.update" variant="outline" onClick={() => ask(asks.expire())}>
          Run simulated expiry check
        </Button>
      }
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={promotionSource('usage-history', 'Reference, code, promotion, customer or order')}
        initial={{ ...recent(), ...Object.fromEntries(params) }}
        filters={{
          status: redemptionStatuses,
          code: 'text',
          type: [
            'Percentage',
            'Fixed Amount',
            'Tiered',
            'Flash Sale',
            'Buy X Get Y',
            'Free Shipping',
          ],
          seller: 'options',
          category: 'options',
          group: 'options',
          campaign: 'options',
          funding: fundingSources,
          from: 'date',
          to: 'date',
        }}
        columns
        bulk={() => null}
        to={(r) => root + 'usage-history/' + r.id}
        actions={(r) => ({
          'View order': !!r.context?.order && '/admin/orders/list/' + r.context.order,
          'View promotion':
            !!r.context?.promotion &&
            root + (r.context.view || 'coupons') + '/' + r.context.promotion,
          'View customer': !!r.customerId && '/admin/customers/list/' + r.customerId,
          'Release reservation':
            r.context?.status === 'Reserved' &&
            !r.context.order &&
            (() => ask(asks.release(r.context!.token))),
        })}
      />
      {dialog}
    </Page>
  );
}
