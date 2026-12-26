import { TicketList } from '../../components/TicketList';

export default function RefundIssues() {
  return (
    <TicketList
      title="Return & Refund Issues"
      queue="refund"
      description="Resolving a ticket does not approve or process a refund."
    />
  );
}
