import { Page, Table } from '../../../customers/shared/UI';
import {
  categories,
  channels,
  eventTypes,
  languages,
  purposes,
  root,
  templateStatuses,
} from '../../constants';
import { Go, useStart } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { listSource } from '../../services/notifications';

export default function Templates() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  const op =
    (
      id: string,
      name: 'activate' | 'deactivate' | 'archive' | 'duplicate',
      title: string,
      text: string,
      destructive = false,
    ) =>
    () =>
      ask(
        asks.confirmed(title + ' ' + id, text, { action: 'templateOp', id, op: name }, destructive),
      );
  return (
    <Page
      title="Notification templates"
      description="Reusable messages. A sent notification keeps the content and the version it used, so a template edit never changes history."
      actions={
        <Go to="templates/create" variant="default">
          Create template
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={listSource('templates', 'Template ID, name or key')}
        initial={initial}
        filters={{
          category: categories,
          purpose: purposes,
          channel: channels,
          status: templateStatuses,
          event: eventTypes,
          language: languages,
        }}
        columns
        to={(r) => root + 'templates/' + r.id}
        actions={(r) => {
          const id = r.id;
          const status = String(r.values.Status);
          return {
            'View template': root + 'templates/' + id,
            'Edit template': status !== 'Archived' && root + 'templates/' + id + '/edit',
            'Preview template': root + 'templates/' + id + '?tab=Preview',
            'Duplicate template': op(
              id,
              'duplicate',
              'Duplicate',
              'A copy is made as an inactive template.',
            ),
            'Activate template':
              status === 'Inactive' &&
              op(id, 'activate', 'Activate', 'Rules and the composer can use it.'),
            'Deactivate template':
              status === 'Active' &&
              op(
                id,
                'deactivate',
                'Deactivate',
                'It cannot be chosen. Rules that use it must be disabled first.',
              ),
            'Archive template':
              status !== 'Archived' &&
              op(
                id,
                'archive',
                'Archive',
                'An archived template cannot be used. Its history stays.',
                true,
              ),
          };
        }}
      />
      {dialog}
    </Page>
  );
}
