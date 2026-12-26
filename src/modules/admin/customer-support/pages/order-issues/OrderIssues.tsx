import { TicketList } from '../../components/TicketList';

export default function OrderIssues() {
  return (
    <TicketList
      title="Order Issues"
      queue="order"
      description="Cancellation, delay and delivery problems. Order changes stay in Order Management."
    />
  );
}
