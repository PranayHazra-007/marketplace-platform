import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Circle, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { useMockProcessor } from '@/modules/admin/notifications/hooks/use-processor';
import {
  getInbox,
  inboxAction,
  markAllRead,
  markRead,
  type InboxItem,
} from '@/services/api/notifications';
import { formatDate } from '@/utils/format';

const key = ['admin', 'notifications', 'inbox'];

/** The notification center of the signed-in administrator. Its records come from Notification Management. */
export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('');
  const client = useQueryClient();
  const navigate = useNavigate();
  useMockProcessor();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [...key, category],
    queryFn: ({ signal }) => getInbox({ limit: '8', ...(category ? { category } : {}) }, signal),
    refetchInterval: 60_000,
  });
  const done = () => void client.invalidateQueries({ queryKey: ['admin', 'notifications'] });
  const read = useMutation({ mutationFn: markRead, onSuccess: done });
  const all = useMutation({ mutationFn: markAllRead, onSuccess: done });
  const act = useMutation({
    mutationFn: (v: { id: string; op: 'unread' | 'dismiss' | 'click' }) => inboxAction(v.id, v.op),
    onSuccess: done,
  });
  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];
  function openItem(item: InboxItem) {
    setOpen(false);
    act.mutate({ id: item.id, op: 'click' });
    if (item.link) navigate(item.link);
  }
  return (
    <Dropdown.Root open={open} onOpenChange={setOpen}>
      <Dropdown.Trigger asChild>
        <Button
          className="notification-trigger"
          variant="ghost"
          size="icon"
          aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'}
        >
          <Bell />
          {unread > 0 && <span className="notification-dot" />}
        </Button>
      </Dropdown.Trigger>
      <MenuContent className="notification-menu">
        <div className="notification-heading">
          <h2>Notifications</h2>
          {unread > 0 && <span>{unread} unread</span>}
        </div>
        {(data?.categories.length ?? 0) > 1 && (
          <div className="px-3 pb-2">
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              style={{ width: '100%' }}
            >
              <option value="">All categories</option>
              {data?.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        )}
        {isPending && (
          <p className="menu-message" role="status">
            Loading notifications…
          </p>
        )}
        {isError && (
          <MenuItem
            onSelect={(event) => {
              event.preventDefault();
              void refetch();
            }}
          >
            Retry notifications
          </MenuItem>
        )}
        {!isPending && !isError && items.length === 0 && (
          <p className="menu-message">You’re all caught up.</p>
        )}
        {items.map((item) => (
          <MenuItem
            key={item.id}
            className="notification-row"
            onSelect={(event) => {
              event.preventDefault();
              if (item.link) openItem(item);
              else read.mutate(item.id);
            }}
            aria-label={item.title + '. ' + (item.read ? 'Read' : 'Unread')}
          >
            <span className="notification-icon">
              <Bell />
            </span>
            <span>
              <strong>{item.title}</strong>
              <span>{item.message}</span>
              <small>
                {item.category} · {formatDate(item.at)}
              </small>
            </span>
            {!item.read && <Circle className="unread-dot" />}
            <button
              type="button"
              aria-label={'Dismiss ' + item.title}
              onClick={(e) => {
                e.stopPropagation();
                act.mutate({ id: item.id, op: 'dismiss' });
              }}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <X size={14} />
            </button>
          </MenuItem>
        ))}
        {items.some((i) => !i.read) && (
          <MenuItem
            className="notification-all"
            onSelect={(event) => {
              event.preventDefault();
              items.filter((i) => !i.read).forEach((i) => read.mutate(i.id));
            }}
          >
            Mark shown as read
          </MenuItem>
        )}
        {unread > 0 && (
          <MenuItem
            className="notification-all"
            onSelect={(event) => {
              event.preventDefault();
              all.mutate();
            }}
          >
            <CheckCheck /> Mark all as read
          </MenuItem>
        )}
        <MenuItem asChild className="notification-all">
          <Link to="/admin/notifications/inbox" onClick={() => setOpen(false)}>
            View all my notifications
          </Link>
        </MenuItem>
      </MenuContent>
    </Dropdown.Root>
  );
}
