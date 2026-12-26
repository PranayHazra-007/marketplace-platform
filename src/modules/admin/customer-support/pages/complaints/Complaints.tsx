import { TicketList } from '../../components/TicketList';

export default function Complaints() {
  return (
    <TicketList
      title="Customer Complaints"
      queue="complaint"
      description="Complaint tickets with assignment, resolution and escalation."
    />
  );
}
