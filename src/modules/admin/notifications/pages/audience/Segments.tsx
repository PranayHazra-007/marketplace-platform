import { Page, Table } from '../../../customers/shared/UI';
import { recipientTypes, root, segmentStatuses } from '../../constants';
import { Go, useStart } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { listSource } from '../../services/notifications';

export default function Segments() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  const op =
    (
      id: string,
      name: 'activate' | 'deactivate' | 'duplicate' | 'archive',
      title: string,
      text: string,
      destructive = false,
    ) =>
    () =>
      ask(
        asks.confirmed(title + ' ' + id, text, { action: 'segmentOp', id, op: name }, destructive),
      );
  return (
    <Page
      title="Audience segments"
      description="Groups of people. A dynamic segment is worked out again each time it is used. Counts come from the customer, seller, agent and admin records."
      actions={
        <Go to="audience/create" variant="default">
          Create segment
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('segments', 'Segment ID, name or description')}
        initial={initial}
        filters={{
          status: segmentStatuses,
          recipientType: recipientTypes,
          type: ['Static', 'Dynamic'],
        }}
        columns
        to={(r) => root + 'audience/' + r.id}
        actions={(r) => {
          const id = r.id;
          const status = String(r.values.Status);
          return {
            'View segment': root + 'audience/' + id,
            'Edit segment': status !== 'Archived' && root + 'audience/' + id + '/edit',
            'Preview recipients': root + 'audience/' + id,
            'Duplicate segment': op(id, 'duplicate', 'Duplicate', 'An inactive copy is made.'),
            'Activate segment':
              status === 'Inactive' &&
              op(id, 'activate', 'Activate', 'It can be chosen as an audience.'),
            'Deactivate segment':
              status === 'Active' &&
              op(
                id,
                'deactivate',
                'Deactivate',
                'It cannot be chosen. It must not be used by an active rule or a waiting notification.',
              ),
            'Archive segment':
              status !== 'Archived' &&
              op(id, 'archive', 'Archive', 'An archived segment cannot be used.', true),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
