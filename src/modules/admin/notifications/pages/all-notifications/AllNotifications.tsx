import { Page, Table } from '../../../customers/shared/UI';
import {
  categories,
  notificationStatuses,
  purposes,
  recipientTypes,
  root,
  channels,
  deliveryStatuses,
  sources,
} from '../../constants';
import { Go, useStart } from '../../components/ui';
import { asks, useNotificationActions } from '../../components/use-actions';
import { listSource } from '../../services/notifications';

export default function AllNotifications() {
  const { key, initial } = useStart();
  const { ask, dialog, actions } = useNotificationActions();
  return (
    <Page
      title="All notifications"
      description="Every manual, automated and announcement notification. Counts come from the simulated delivery records."
      actions={
        <Go to="create" variant="default">
          Create notification
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('all', 'Notification ID or title')}
        initial={initial}
        filters={{
          category: categories,
          purpose: purposes,
          channel: channels,
          recipientType: recipientTypes,
          status: notificationStatuses,
          delivery: deliveryStatuses,
          source: sources,
          createdBy: 'options',
          from: 'date',
          to: 'date',
        }}
        columns
        bulk={(ids, clear) => (
          <>
            {(['dispatch', 'cancel', 'retry', 'archive', 'delete'] as const).map((op) => (
              <button
                key={op}
                type="button"
                className="underline"
                onClick={() => ask({ ...asks.bulk(op, ids), done: clear })}
              >
                {
                  {
                    dispatch: 'Send drafts',
                    cancel: 'Cancel scheduled',
                    retry: 'Retry failures',
                    archive: 'Archive',
                    delete: 'Delete drafts',
                  }[op]
                }
              </button>
            ))}
          </>
        )}
        to={(r) => root + r.id}
        actions={actions}
      />
      {dialog}
    </Page>
  );
}
