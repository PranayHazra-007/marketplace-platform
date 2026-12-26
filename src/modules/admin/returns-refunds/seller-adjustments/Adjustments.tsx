import { Page, Table } from '../../customers/shared/UI';
import { adjustmentTypes, root } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';

export default function Adjustments() {
  const { key, initial } = useStart();
  return (
    <Page
      title="Seller adjustments"
      description="Effects of returns on seller earnings and marketplace commission. Payouts and settlements are not changed."
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('adjustments', 'Adjustment, return, order or seller')}
        initial={initial}
        filters={{
          type: adjustmentTypes,
          seller: 'options',
          settlement: ['Before settlement', 'After settlement'],
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'seller-adjustments/' + r.id}
        actions={(r) => ({
          'View return': root + 'requests/' + r.context?.return,
          'View seller': '/admin/sellers/list/' + r.context?.seller,
          'View order': '/admin/orders/list/' + r.context?.order,
        })}
      />
    </Page>
  );
}
