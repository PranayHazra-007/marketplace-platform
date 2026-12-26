import { TicketList } from '../../components/TicketList';

export default function PaymentIssues() {
  return (
    <TicketList
      title="Payment Issues"
      queue="payment"
      description="Payment questions linked to Payment Management. Tickets cannot change financial records."
    />
  );
}
