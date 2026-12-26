import { Panel } from '../../customers/shared/UI';
import { DateTime, Num, Sel, Text } from '../shared/components/fields';
import { EntryEditor } from '../shared/components/EntryEditor';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import type { CategoryCollection, Config } from '../shared/types/domain';

const blank = (c: Config): CategoryCollection => ({
  name: '',
  title: '',
  categoryIds: [],
  layout: 'Grid',
  columns: { desktop: c.settings.categoryColumns, tablet: 3, mobile: 2 },
  imageStyle: 'Rounded',
  from: '',
  to: '',
});
export default function CategoryCollectionEditor() {
  return (
    <EntryEditor kind="category-collection" noun="category collection" blank={blank}>
      {({ config }) => (
        <>
          <Panel title="Collection">
            <div className="cu-fields">
              <Text name="name" label="Collection name" maxLength={120} />
              <Text name="title" label="Section title" maxLength={120} />
              <Sel name="layout" label="Layout" options={['Grid', 'Carousel', 'Featured Tiles']} />
              <Sel
                name="imageStyle"
                label="Image appearance"
                options={['Rounded', 'Square', 'Circle']}
              />
              <Num name="columns.desktop" label="Columns on desktop" />
              <Num name="columns.tablet" label="Columns on tablet" />
              <Num name="columns.mobile" label="Columns on mobile" />
              <DateTime name="from" label="Show from" zone={config.settings.timeZone} />
              <DateTime name="to" label="Show until" zone={config.settings.timeZone} />
            </div>
          </Panel>
          <Panel title="Categories">
            <OrderedPicker
              name="categoryIds"
              title="Categories"
              note="Roots and subcategories can be mixed. Search by name or by path."
              options={config.categories.map((c) => ({
                id: c.id,
                name: c.name,
                detail:
                  (c.path !== c.name ? c.path : 'Root category') +
                  (c.visible ? '' : ' · not visible'),
              }))}
            />
            <p>
              Only categories that are active, with every parent active, show on the storefront.
            </p>
          </Panel>
        </>
      )}
    </EntryEditor>
  );
}
