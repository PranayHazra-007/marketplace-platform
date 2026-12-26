import { Page, Table } from '../../../customers/shared/UI';
import { Go } from '../../components/ui';
import { root } from '../../constants';
import { source, useSend } from '../../hooks/use-support';

export default function Articles() {
  const send = useSend();
  const move = (id: string, status: 'Draft' | 'Published' | 'Archived') => () =>
    send.mutate({ action: 'articleStatus', id, status });
  return (
    <Page
      title="Knowledge Base"
      description="Public help articles and internal support documentation."
      actions={
        <Go to="knowledge-base/create" primary>
          New article
        </Go>
      }
    >
      <Table
        source={source('articles', 'articles', 'Title, content or tag')}
        resource="customers"
        filters={{ category: 'options', status: 'options', visibility: 'options' }}
        to={(r) => root + 'knowledge-base/' + r.id}
        columns
        actions={(r) => {
          const status = r.context?.status;
          return {
            Edit: status !== 'Archived' && root + 'knowledge-base/' + r.id + '/edit',
            Publish: status === 'Draft' && move(r.id, 'Published'),
            Unpublish: status === 'Published' && move(r.id, 'Draft'),
            Archive: status !== 'Archived' && move(r.id, 'Archived'),
            'Restore to draft': status === 'Archived' && move(r.id, 'Draft'),
          };
        }}
      />
    </Page>
  );
}
