import { Page, Table } from '../../../customers/shared/UI';
import {
  announcementAudiences,
  announcementStatuses,
  announcementTypes,
  priorities,
  root,
} from '../../constants';
import { Go, useStart } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { listSource } from '../../services/notifications';

export default function Announcements() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  const op =
    (
      id: string,
      name: 'publish' | 'schedule' | 'unpublish' | 'duplicate' | 'archive',
      title: string,
      text: string,
      destructive = false,
    ) =>
    () =>
      ask(
        asks.confirmed(
          title + ' ' + id,
          text,
          { action: 'announcementOp', id, op: name, by: '' },
          destructive,
        ),
      );
  return (
    <Page
      title="Announcements"
      description="Messages for everyone or for one group. Announcements are not CMS banners and do not change the homepage."
      actions={
        <Go to="announcements/create" variant="default">
          Create announcement
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('announcements', 'Announcement ID, title or description')}
        initial={initial}
        filters={{
          status: announcementStatuses,
          type: announcementTypes,
          audience: announcementAudiences,
          priority: priorities,
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'announcements/' + r.id}
        actions={(r) => {
          const id = r.id;
          const status = String(r.values.Status);
          const editable = status === 'Draft' || status === 'Scheduled';
          return {
            'View announcement': root + 'announcements/' + id,
            'Edit announcement': editable && root + 'announcements/' + id + '/edit',
            'Preview announcement': root + 'announcements/' + id,
            'Publish announcement':
              editable &&
              op(
                id,
                'publish',
                'Publish',
                'It shows from its start date and creates one in-app notification for its audience.',
              ),
            'Schedule announcement':
              status === 'Draft' &&
              op(
                id,
                'schedule',
                'Schedule',
                'It publishes at its start date while this application is open.',
              ),
            'Unpublish announcement':
              (status === 'Published' || status === 'Scheduled') &&
              op(id, 'unpublish', 'Unpublish', 'It goes back to a draft.'),
            'Duplicate announcement': op(
              id,
              'duplicate',
              'Duplicate',
              'A new draft is made from this announcement.',
            ),
            'Archive announcement':
              status !== 'Archived' &&
              op(id, 'archive', 'Archive', 'An archived announcement is no longer shown.', true),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
