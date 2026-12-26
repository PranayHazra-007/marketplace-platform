import { cn } from '@/lib/utils';

const tones: Record<string, string> = {
  Delivered: 'green',
  Paid: 'green',
  Active: 'green',
  Verified: 'green',
  Posted: 'green',
  Suspended: 'amber',
  Blocked: 'rose',
  Frozen: 'amber',
  Inactive: 'neutral',
  Featured: 'violet',
  'In stock': 'green',
  'In Stock': 'green',
  Pending: 'amber',
  'Awaiting payment': 'amber',
  'Low stock': 'amber',
  'Low Stock': 'amber',
  'Under review': 'amber',
  Cancelled: 'rose',
  'Out of stock': 'rose',
  'Out Of Stock': 'rose',
  Confirmed: 'blue',
  Shipped: 'blue',
  'Out for Delivery': 'teal',
  Processing: 'violet',
  Packed: 'violet',
  Refunded: 'neutral',
  Returned: 'rose',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('status-badge', 'tone-' + (tones[status] ?? 'neutral'))}>
      <span aria-hidden="true" />
      {status}
    </span>
  );
}
