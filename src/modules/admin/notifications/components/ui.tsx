import { Bell, Mail, MessageCircle, MessageSquare, Smartphone } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Go as PlainGo } from '../../payments/shared/UI';
import { root } from '../constants';
import type { NotificationChannel } from '../types';

export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
/** Filters from the address bar, so links can open a filtered list. */
export const useStart = () => {
  const [params] = useSearchParams();
  return { key: params.toString(), initial: Object.fromEntries(params) };
};
const icons = {
  'In-App': Bell,
  Email: Mail,
  SMS: MessageSquare,
  Push: Smartphone,
  WhatsApp: MessageCircle,
} as const;
export function ChannelIcon({
  channel,
  size = 14,
}: {
  channel: NotificationChannel;
  size?: number;
}) {
  const Icon = icons[channel];
  return <Icon size={size} aria-hidden="true" />;
}
export function Channels({ list }: { list: readonly NotificationChannel[] }) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      {list.map((c) => (
        <span key={c} className="inline-flex items-center gap-1">
          <ChannelIcon channel={c} />
          {c}
        </span>
      ))}
    </span>
  );
}
/** A value with a label, for details pages. Values can be any element. */
export function Facts({ data }: { data: Record<string, ReactNode> }) {
  return (
    <dl className="cu-fields">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd style={{ overflowWrap: 'anywhere' }}>
            {v === '' || v === null || v === undefined ? '—' : v}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export const simulated = 'Simulated. No real message is sent and no provider is contacted.';
