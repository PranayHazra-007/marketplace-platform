import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Select, Table, type FilterSpec } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { recent } from '../../payments/shared/format';
import { kindOf, moderationStatuses, reportNames, root } from '../shared/domain';
import { reviewsSource } from '../shared/service';
import { pathOf } from '../shared/use-ask';

type Name = (typeof reportNames)[number];
const period: FilterSpec = { from: 'date', to: 'date' };
const reviews: FilterSpec = {
  ...period,
  product: 'text',
  sku: 'text',
  category: 'options',
  brand: 'options',
  seller: 'options',
  partner: 'options',
  customer: 'text',
  rating: ['1', '2', '3', '4', '5'],
  moderation: moderationStatuses,
  verified: ['Yes', 'No'],
};
const notes: Partial<Record<Name, string>> = {
  'Product Review Report':
    'Average rating is the sum of published star ratings divided by the number of published ratings. Reviews and unique customers are counted separately.',
  'Verified Purchase Review Report':
    'Verified purchase review rate is verified reviews divided by the reviews of the selected cohort, times 100.',
  'Moderation Performance Report':
    'Hours run from submission to each decision. The star rating is never an input.',
  'Review Reply Report':
    'Seller reply rate is published seller replies divided by published reviews that allow a reply, times 100.',
  'Customer Satisfaction Report':
    'A score needs at least three published ratings. Fewer is shown as insufficient data.',
  'Low-rated Products Report':
    'Products with at least two published reviews and an average below 3.5.',
};
function target(name: Name, r: Row) {
  const id = r.id;
  const kind = kindOf(id);
  if (kind) return root + pathOf(kind) + id;
  if (id.startsWith('RPT-')) return root + 'reported/' + id;
  if (id.startsWith('MED-')) return root + 'media/' + id;
  if (id.startsWith('RPL-')) return root + 'replies/' + id;
  if (name === 'Category-wise Rating Report' || name === 'Verified Purchase Review Report')
    return root + 'products?category=' + encodeURIComponent(id);
  if (name === 'Brand-wise Rating Report') return root + 'products?brand=' + encodeURIComponent(id);
  if (name === 'Seller Rating Report' || name === 'Customer Satisfaction Report')
    return root + 'sellers?seller=' + encodeURIComponent(id);
  if (name === 'Shipping Partner Rating Report')
    return root + 'delivery?partner=' + encodeURIComponent(String(r.values.Name));
  if (name === 'Moderation Performance Report') return root + 'moderation';
  return root + 'products?productId=' + encodeURIComponent(id);
}
export default function Reports() {
  const [params, set] = useSearchParams();
  const { report: requested, ...rest } = Object.fromEntries(params);
  const report = reportNames.find((r) => r === requested) ?? reportNames[0];
  return (
    <Page
      title="Review reports"
      description="Simulated records of this browser. Reports identify customers by code only."
    >
      <Panel>
        <Select
          title="Report"
          empty=""
          value={report}
          set={(r) => set({ report: r })}
          options={reportNames}
        />
        <p>
          The CSV holds every row that matches the filters.{' '}
          {notes[report] ?? 'Averages use approved and published ratings only.'}
        </p>
      </Panel>
      <Table
        key={report + JSON.stringify(rest)}
        resource="customers"
        source={reviewsSource('reports', 'Search this report')}
        fixed={{ report }}
        initial={Object.keys(rest).length ? rest : recent()}
        filters={reviews}
        columns
        to={(r) => target(report, r)}
      />
    </Page>
  );
}
