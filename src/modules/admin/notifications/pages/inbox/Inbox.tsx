import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { getInbox, inboxAction, markAllRead, markRead } from '@/services/api/notifications';
import { Go } from '../../components/ui';

/** Notifications that the signed-in administrator received. The management screens are a different thing. */
export default function Inbox() {
  const [category, setCategory] = useState('');
  const [unread, setUnread] = useState(false);
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'notifications', 'inbox', 'page', category, unread],
    queryFn: () =>
      getInbox({
        limit: '100',
        ...(category ? { category } : {}),
        ...(unread ? { unread: 'Yes' } : {}),
      }),
  });
  const done = () => void client.invalidateQueries({ queryKey: ['admin', 'notifications'] });
  const read = useMutation({ mutationFn: markRead, onSuccess: done });
  const all = useMutation({ mutationFn: markAllRead, onSuccess: done });
  const act = useMutation({
    mutationFn: (v: { id: string; op: 'unread' | 'dismiss' | 'click' }) => inboxAction(v.id, v.op),
    onSuccess: done,
  });
  return (
    <Page
      title="My notifications"
      description="Messages sent to you as the signed-in administrator. Read, unread and dismissed states belong to you only."
      actions={<Go to="all">Notification management</Go>}
    >
      <Panel>
        <div className="cu-line">
          <Select
            title="Category"
            value={category}
            options={q.data?.categories ?? []}
            set={setCategory}
          />
          <label className="cu-check">
            <input type="checkbox" checked={unread} onChange={(e) => setUnread(e.target.checked)} />{' '}
            Unread only
          </label>
          <Button
            variant="outline"
            disabled={all.isPending || !q.data?.unread}
            onClick={() => all.mutate()}
          >
            Mark all as read
          </Button>
          <span>{q.data ? q.data.unread + ' unread' : ''}</span>
        </div>
        {!q.data ? (
          <Wait query={q} />
        ) : !q.data.items.length ? (
          <p>You’re all caught up.</p>
        ) : (
          <ul className="grid gap-2">
            {q.data.items.map((i) => (
              <li key={i.id} className="border-l-2 pl-4 py-2" style={{ opacity: i.read ? 0.8 : 1 }}>
                <div className="cu-line">
                  {!i.read && <strong aria-label="Unread">●</strong>}
                  <strong>{i.title}</strong>
                  {badge(i.priority)}
                  <small>
                    {i.category} · {when(i.at)}
                  </small>
                </div>
                <p>{i.message}</p>
                <div className="cu-line">
                  {i.link && (
                    <Link
                      className="underline"
                      to={i.link}
                      onClick={() => act.mutate({ id: i.id, op: 'click' })}
                    >
                      {i.linkLabel}
                    </Link>
                  )}
                  {i.read ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act.mutate({ id: i.id, op: 'unread' })}
                    >
                      Mark as unread
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => read.mutate(i.id)}>
                      Mark as read
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => act.mutate({ id: i.id, op: 'dismiss' })}
                  >
                    Dismiss
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Page>
  );
}
