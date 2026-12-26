import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Go } from '../../components/ui';
import { useSend, useSupport } from '../../hooks/use-support';
import type { KnowledgeBaseArticle } from '../../types';

export default function ArticleDetails() {
  const { articleId = '' } = useParams();
  const q = useSupport<KnowledgeBaseArticle>('articles/' + articleId);
  const send = useSend();
  const a = q.data;
  if (!a || q.error || a.id !== articleId) return <Wait query={q} />;
  const move = (status: KnowledgeBaseArticle['status'], name: string) => (
    <Button
      variant="outline"
      size="sm"
      disabled={send.isPending}
      onClick={() => send.mutate({ action: 'articleStatus', id: a.id, status })}
    >
      {name}
    </Button>
  );
  return (
    <Page title={a.title} description="Preview" actions={<Go to="knowledge-base">All articles</Go>}>
      <div className="cu-line">
        {badge(a.status)}
        {badge(a.visibility)}
        {a.status !== 'Archived' && <Go to={'knowledge-base/' + a.id + '/edit'}>Edit</Go>}
        {a.status === 'Draft' && move('Published', 'Publish')}
        {a.status === 'Published' && move('Draft', 'Unpublish')}
        {a.status !== 'Archived' ? move('Archived', 'Archive') : move('Draft', 'Restore to draft')}
      </div>
      <Panel>
        <p className="max-w-3xl whitespace-pre-wrap break-words">{a.content}</p>
      </Panel>
      <Panel title="Details">
        <Facts
          data={{
            Category: a.category,
            Slug: a.slug,
            Tags: a.tags.join(', ') || '—',
            Author: a.author,
            Created: when(a.createdAt),
            Updated: when(a.updatedAt),
          }}
        />
      </Panel>
    </Page>
  );
}
