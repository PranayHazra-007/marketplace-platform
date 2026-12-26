import { Panel } from '../../customers/shared/UI';
import { BlockEditor } from '../shared/components/BlockEditor';
import { Check, Sel, Text, Area } from '../shared/components/fields';
import { EntryEditor } from '../shared/components/EntryEditor';
import { MediaField } from '../shared/components/MediaPicker';
import { pageTypes, type Page } from '../shared/types/domain';
import { Link } from 'react-router-dom';
import { useParams } from 'react-router-dom';

const blank = (c: { settings: { template: Page['template'] } }): Page => ({
  title: '',
  slug: '',
  type: 'General',
  shortDescription: '',
  blocks: [],
  featuredImage: '',
  template: c.settings.template,
  demoContent: false,
});
export default function PageEditor() {
  const { id } = useParams();
  return (
    <EntryEditor kind="page" noun="page" blank={blank}>
      {({ config }) => (
        <>
          <Panel title="Page">
            <div className="cu-fields">
              <Text name="title" label="Title" maxLength={160} />
              <Text
                name="slug"
                label="Slug"
                note="Lowercase letters, numbers and hyphens. Reserved paths are refused."
              />
              <Sel name="type" label="Page type" options={pageTypes} />
              <Sel
                name="template"
                label="Template"
                options={['Standard', 'Narrow', 'Full width']}
              />
            </div>
            <Area name="shortDescription" label="Short description" rows={2} maxLength={300} />
            <MediaField name="featuredImage" label="Featured image" />
            <Check
              name="demoContent"
              label="This is demonstration content that needs review before production"
            />
            {id && (
              <Link className="underline" to={'/admin/cms/pages/' + id + '/preview'}>
                Open the full page preview
              </Link>
            )}
          </Panel>
          <BlockEditor config={config} />
        </>
      )}
    </EntryEditor>
  );
}
