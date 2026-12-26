import { Link } from 'react-router-dom';
import { Panel } from '../../../customers/shared/UI';
import { Records } from '../../../payments/shared/UI';
import { TicketList } from '../../components/TicketList';
import { useSupport } from '../../hooks/use-support';
import type { References } from '../../types';

export default function SellerDisputes() {
  const disputes = useSupport<References>('references').data?.disputeId ?? [];
  return (
    <TicketList
      title="Seller Disputes"
      queue="dispute"
      description="Support conversations about disputes. Financial decisions stay with the original dispute record."
    >
      <Panel title="Existing dispute records">
        <Records
          columns={['Record', 'Open in its module']}
          rows={disputes.map((d) => ({
            id: d.path,
            cells: [
              d.name,
              <Link key="l" className="underline" to={d.path}>
                View
              </Link>,
            ],
          }))}
          empty="No payment, return or seller dispute records."
        />
      </Panel>
    </TicketList>
  );
}
