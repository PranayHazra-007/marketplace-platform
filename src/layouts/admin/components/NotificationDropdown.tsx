import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, Circle, Package, RotateCcw, Store } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { getNotifications } from '@/services/api/notifications';
import { useNotificationRead } from '@/stores/notifications';
import { formatDate } from '@/utils/format';

const icons = { inventory: Package, seller: Store, refund: RotateCcw };

export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin', 'notifications'],
    queryFn: ({ signal }) => getNotifications(signal),
  });
  const read = useNotificationRead((state) => state.read);
  const setRead = useNotificationRead((state) => state.setRead);
  const unread = data.filter((item) => !(read[item.id] ?? !item.unread));

  return (
    <Dropdown.Root open={open} onOpenChange={setOpen}>
      <Dropdown.Trigger asChild>
        <Button
          className="notification-trigger"
          variant="ghost"
          size="icon"
          aria-label={
            unread.length ? 'Notifications, ' + unread.length + ' unread' : 'Notifications'
          }
        >
          <Bell />
          {unread.length > 0 && <span className="notification-dot" />}
        </Button>
      </Dropdown.Trigger>
      <MenuContent className="notification-menu">
        <div className="notification-heading">
          <h2>Notifications</h2>
          {unread.length > 0 && <span>{unread.length} unread</span>}
        </div>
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
        {!isPending && !isError && data.length === 0 && (
          <p className="menu-message">You’re all caught up.</p>
        )}
        {data.map((item) => {
          const Icon = icons[item.kind];
          const isRead = read[item.id] ?? !item.unread;
          return (
            <MenuItem
              key={item.id}
              className="notification-row"
              onSelect={(event) => {
                event.preventDefault();
                setRead([item.id], !isRead);
              }}
              aria-label={item.title + '. ' + (isRead ? 'Mark as unread' : 'Mark as read')}
            >
              <span className="notification-icon">
                <Icon />
              </span>
              <span>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
                <small>{formatDate(item.date)}</small>
              </span>
              {!isRead && <Circle className="unread-dot" />}
            </MenuItem>
          );
        })}
        {data.length > 0 && (
          <MenuItem
            className="notification-all"
            disabled={!unread.length}
            onSelect={(event) => {
              event.preventDefault();
              setRead(
                unread.map((item) => item.id),
                true,
              );
            }}
          >
            <CheckCheck /> Mark all as read
          </MenuItem>
        )}
      </MenuContent>
    </Dropdown.Root>
  );
}
