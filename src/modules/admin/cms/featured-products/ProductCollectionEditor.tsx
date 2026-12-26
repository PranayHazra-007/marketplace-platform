import { useFormContext } from 'react-hook-form';
import { Panel } from '../../customers/shared/UI';
import { DateTime, Num, Sel, Text, Area } from '../shared/components/fields';
import { EntryEditor } from '../shared/components/EntryEditor';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import { Picker } from '../../promotions/shared/UI';
import { Controller } from 'react-hook-form';
import {
  collectionTypes,
  productSorts,
  type Config,
  type ProductCollection,
} from '../shared/types/domain';

const blank = (c: Config): ProductCollection => ({
  name: '',
  type: 'Featured Products',
  title: '',
  description: '',
  productIds: [],
  categoryIds: [],
  brandIds: [],
  sellerIds: [],
  minPrice: 0,
  maxPrice: 0,
  minRating: 0,
  stock: 'Any',
  promotion: 'Any',
  sort: 'Collection default',
  max: 8,
  layout: 'Grid',
  columns: { desktop: c.settings.productColumns, tablet: 2, mobile: 2 },
  from: '',
  to: '',
});
const rules: Record<string, string> = {
  'Manually Selected Products': 'Shows the chosen products in the chosen order.',
  'Featured Products': 'Products marked as featured in Product Management.',
  'Best Sellers':
    'Documented rule: units on non-cancelled mock orders, all time. Nothing is invented when there are no orders.',
  'Trending Products': 'Documented rule: units on non-cancelled mock orders in the last 14 days.',
  'New Arrivals': 'The most recently published products.',
  'Top-rated Products':
    'The average of published reviews from Reviews & Ratings. Products without reviews are left out.',
  'Category-specific Products': 'Products in the chosen categories and their subcategories.',
  'Brand-specific Products': 'Products of the chosen brands.',
  'Seller-specific Products': 'Products of the chosen sellers.',
  'Discounted Products': 'Products with an active discount, or a price below the list price.',
  'Flash Sale Products': 'Products that are in a flash sale that is running now.',
};
function Body({ config }: { config: Config }) {
  const { watch, control } = useFormContext();
  const type = watch('type') as string;
  return (
    <>
      <Panel title="Collection">
        <div className="cu-fields">
          <Text name="name" label="Collection name" maxLength={120} />
          <Sel name="type" label="Collection type" options={collectionTypes} note={rules[type]} />
          <Text name="title" label="Section title" maxLength={120} />
          <Sel name="layout" label="Layout" options={['Grid', 'Carousel']} />
          <Num name="max" label="Most products shown" note="1 to 24." />
          <Sel name="sort" label="Sorting" options={productSorts} />
          <Num name="columns.desktop" label="Columns on desktop" />
          <Num name="columns.tablet" label="Columns on tablet" />
          <Num name="columns.mobile" label="Columns on mobile" />
          <DateTime name="from" label="Show from" zone={config.settings.timeZone} />
          <DateTime name="to" label="Show until" zone={config.settings.timeZone} />
        </div>
        <Area name="description" label="Description" rows={2} maxLength={300} />
      </Panel>
      {type === 'Manually Selected Products' && (
        <Panel title="Products">
          <OrderedPicker
            name="productIds"
            title="Products"
            options={config.products.map((p) => ({
              id: p.id,
              name: p.name,
              detail: p.eligible ? '' : 'not published',
            }))}
            note="Products that are not eligible are skipped on the storefront."
          />
        </Panel>
      )}
      <Panel title="Rules and filters">
        <p>
          Filters narrow every type. Products that are archived, unapproved, hidden, or from an
          inactive seller, category or brand are always left out.
        </p>
        {(['categoryIds', 'brandIds', 'sellerIds'] as const).map((k) => (
          <Controller
            key={k}
            control={control}
            name={k}
            render={({ field }) => (
              <Picker
                title={k === 'categoryIds' ? 'Categories' : k === 'brandIds' ? 'Brands' : 'Sellers'}
                value={field.value as string[]}
                set={field.onChange}
                options={
                  k === 'categoryIds'
                    ? config.categories.map((c) => ({ id: c.id, name: c.name, detail: c.path }))
                    : k === 'brandIds'
                      ? config.brands.map((b) => ({ id: b.id, name: b.name }))
                      : config.sellers.map((s) => ({
                          id: s.id,
                          name: s.name,
                          detail: s.active ? '' : 'inactive',
                        }))
                }
              />
            )}
          />
        ))}
        <div className="cu-fields">
          <Num
            name="minPrice"
            label="Lowest price (paise)"
            note="Uses the current price, including an active discount. 0 is no limit."
          />
          <Num name="maxPrice" label="Highest price (paise)" />
          <Num
            name="minRating"
            label="Lowest average rating"
            step="any"
            note="0 to 5, from published reviews."
          />
          <Sel
            name="stock"
            label="Stock"
            options={['Any', 'In stock only']}
            note="Read from Inventory Management."
          />
          <Sel name="promotion" label="Promotion" options={['Any', 'Discounted only']} />
        </div>
      </Panel>
    </>
  );
}
export default function ProductCollectionEditor() {
  return (
    <EntryEditor kind="product-collection" noun="product collection" blank={blank}>
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
