import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { makeSlug } from '@/lib/slug';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { Go } from '../../components/ui';
import { articleCategories, root } from '../../constants';
import { useSend, useSupport } from '../../hooks/use-support';
import { articleSchema } from '../../schemas';
import type { KnowledgeBaseArticle } from '../../types';
import type { z } from 'zod';

type Input = z.infer<typeof articleSchema>;

export default function ArticleEditor() {
  const { articleId } = useParams();
  const q = useSupport<KnowledgeBaseArticle>(
    'articles/' + articleId,
    undefined,
    Boolean(articleId),
  );
  if (articleId && q.data?.id !== articleId) return <Wait query={q} />;
  return <Form key={articleId ?? 'new'} article={articleId ? q.data : undefined} />;
}

function Form({ article }: { article?: KnowledgeBaseArticle }) {
  const send = useSend();
  const navigate = useNavigate();
  const committed = useRef(false);
  const [preview, setPreview] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors, isDirty },
  } = useForm<Input>({
    resolver: zodResolver(articleSchema),
    defaultValues: article ?? {
      title: '',
      slug: '',
      category: 'General FAQs',
      content: '',
      tags: [],
      visibility: 'Public',
    },
  });
  const error = (key: keyof Input) =>
    errors[key] && <span role="alert">{errors[key]?.message}</span>;
  return (
    <Page
      title={article ? 'Edit article' : 'New article'}
      description="New articles start as drafts."
    >
      <UnsavedWarning dirty={isDirty} pending={send.isPending} committed={committed} />
      <form
        className="cu"
        noValidate
        onSubmit={handleSubmit((data) =>
          send.mutate(
            { action: 'article', id: article?.id ?? '', data },
            {
              onSuccess: ({ id }) => {
                committed.current = true;
                navigate(root + 'knowledge-base/' + (article?.id ?? id));
              },
            },
          ),
        )}
      >
        <Panel>
          <div className="cu-fields">
            <label>
              Title
              <input
                {...register('title', {
                  onChange: (e) => {
                    if (!article) setValue('slug', makeSlug(e.target.value));
                  },
                })}
              />
              {error('title')}
            </label>
            <label>
              Slug
              <input {...register('slug')} />
              {error('slug')}
            </label>
            <label>
              Category
              <select {...register('category')}>
                {articleCategories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Visibility
              <select {...register('visibility')}>
                <option>Public</option>
                <option>Internal</option>
              </select>
            </label>
            <label>
              Tags (comma separated)
              <input
                defaultValue={getValues('tags').join(', ')}
                onChange={(e) =>
                  setValue(
                    'tags',
                    e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                    { shouldDirty: true },
                  )
                }
              />
              {error('tags')}
            </label>
          </div>
          <label>
            Content
            <textarea rows={14} {...register('content')} />
            {error('content')}
          </label>
          {preview && (
            <p className="whitespace-pre-wrap break-words rounded-md border p-3">
              {watch('content')}
            </p>
          )}
          <div className="cu-line">
            <Button type="submit" disabled={send.isPending}>
              Save
            </Button>
            <Button type="button" variant="outline" onClick={() => setPreview(!preview)}>
              {preview ? 'Hide preview' : 'Preview'}
            </Button>
            <Button type="button" variant="outline" onClick={() => reset()}>
              Reset
            </Button>
            <Go to={article ? 'knowledge-base/' + article.id : 'knowledge-base'}>Cancel</Go>
          </div>
        </Panel>
      </form>
    </Page>
  );
}
