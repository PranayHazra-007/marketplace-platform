import { Controller, useFormContext } from 'react-hook-form';
import { Panel } from '../../customers/shared/UI';
import { Picker } from '../../promotions/shared/UI';
import { BlockEditor } from '../shared/components/BlockEditor';
import { Area, Check, Sel, Text } from '../shared/components/fields';
import { EntryEditor } from '../shared/components/EntryEditor';
import { MediaField } from '../shared/components/MediaPicker';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import { authors, wordsPerMinute, type Article, type Config } from '../shared/types/domain';
import { readingMinutes } from '../shared/utils/rich';

const blank = (): Article => ({
  title: '',
  slug: '',
  excerpt: '',
  blocks: [],
  featuredImage: '',
  authorId: authors[0].id,
  categoryId: '',
  tags: [],
  relatedProductIds: [],
  relatedCategoryIds: [],
  relatedArticleIds: [],
  demoContent: true,
});
function Body({ config }: { config: Config }) {
  const { control, watch } = useFormContext();
  const minutes = readingMinutes((watch('blocks') ?? []) as Article['blocks']);
  return (
    <>
      <Panel title="Article">
        <div className="cu-fields">
          <Text name="title" label="Title" maxLength={160} />
          <Text name="slug" label="Slug" />
          <Sel
            name="authorId"
            label="Author"
            options={authors.map((a) => ({ id: a.id, name: a.name }))}
          />
          <Sel
            name="categoryId"
            label="Blog category"
            options={[
              { id: '', name: 'No category' },
              ...config.blogCategories.map((c) => ({ id: c.id, name: c.name })),
            ]}
          />
        </div>
        <Area name="excerpt" label="Excerpt" rows={2} maxLength={300} />
        <MediaField name="featuredImage" label="Featured image" />
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <label>
              Tags (separated by commas)
              <input
                value={(field.value as string[]).join(', ')}
                onChange={(e) =>
                  field.onChange(
                    e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  )
                }
              />
            </label>
          )}
        />
        <p>
          Estimated reading time: {minutes} min (about {wordsPerMinute} words a minute, rounded up).
        </p>
        <Check
          name="demoContent"
          label="Original sample content, not verified editorial material"
        />
      </Panel>
      <BlockEditor config={config} />
      <Panel title="Related content">
        <OrderedPicker
          name="relatedProductIds"
          title="Related products"
          options={config.products.map((p) => ({
            id: p.id,
            name: p.name,
            detail: p.eligible ? '' : 'not published',
          }))}
        />
        <Controller
          control={control}
          name="relatedCategoryIds"
          render={({ field }) => (
            <Picker
              title="Related categories"
              value={field.value as string[]}
              set={field.onChange}
              options={config.categories.map((c) => ({ id: c.id, name: c.name, detail: c.path }))}
            />
          )}
        />
        <OrderedPicker
          name="relatedArticleIds"
          title="Related articles"
          options={config.entries
            .filter((e) => e.kind === 'article')
            .map((e) => ({ id: e.id, name: e.title, detail: e.status }))}
        />
      </Panel>
    </>
  );
}
export default function ArticleEditor() {
  return (
    <EntryEditor kind="article" noun="article" blank={blank}>
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
