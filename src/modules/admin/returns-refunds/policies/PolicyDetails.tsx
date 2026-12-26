import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { todayKey } from '../../dashboard/utils/dates';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { resolvePolicy } from '../shared/domain';
import { useRecord, useReturnsConfig } from '../shared/service';
import { Go, History } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function PolicyDetails() {
  const { id = '' } = useParams();
  const q = useRecord('return-policies', id);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { policy: p, target, products, count, categories, returns, isDefault, activity } = q.data;
  return (
    <Page
      title={p.name}
      description={p.code + ' · ' + target}
      actions={
        <>
          <Go to={'policies/' + id + '/edit'} variant="default">
            Edit policy
          </Go>
          {!isDefault && (
            <Button permission="returns.update" variant="outline" onClick={() => ask(asks.activate(id, p.name, !p.active))}>
              {p.active ? 'Deactivate' : 'Activate'}
            </Button>
          )}
          <Go to="policies">All policies</Go>
        </>
      }
    >
      <Panel title="Policy">
        <div className="cu-line">
          {badge(p.active ? 'Active' : 'Inactive')}
          {isDefault && <span>Default policy</span>}
        </div>
        <Facts
          data={{
            Scope: p.scope,
            'Applies to': target,
            Returnable: p.returnable,
            'Return window': p.returnDays + ' days after delivery',
            'Replacement window': p.replacementDays + ' days after delivery',
            Exchange: p.exchange,
            'Evidence required': p.evidence,
            'Inspection required': p.inspection,
            'Reverse pickup': p.reversePickup,
            'Refund shipping charge': p.refundShipping,
            'Restock allowed': p.restock,
            'Refund methods': p.methods.join(', '),
            'Accepted reasons': p.reasons.join(', '),
            Priority: p.priority,
            Effective: p.from + (p.to ? ' to ' + p.to : ' onwards'),
            'Returns that used it': returns,
          }}
        />
      </Panel>
      <Preview />
      <Panel title={'Associated products · ' + count}>
        <p>Categories: {categories.join(', ') || 'none'}.</p>
        <Records
          columns={['Product', 'Category']}
          rows={products.map((x) => ({
            id: x.id,
            cells: [
              <Link key="l" className="underline" to={'/admin/products/' + x.id}>
                {x.name}
              </Link>,
              x.category,
            ],
          }))}
          empty="No product is covered."
        />
        <p>A more specific policy can still replace this one for a product.</p>
      </Panel>
      <Panel title="Earlier versions">
        <Records
          columns={['Used until', 'Return days', 'Replacement days', 'Evidence', 'Priority']}
          rows={p.versions
            .slice()
            .reverse()
            .map((v) => ({
              id: v.until,
              cells: [
                when(v.until),
                v.data.returnDays,
                v.data.replacementDays,
                v.data.evidence ? 'Required' : 'Optional',
                v.data.priority,
              ],
            }))}
          empty="The policy was not changed yet."
        />
      </Panel>
      <History rows={activity} title="Policy history" />
      {dialog}
    </Page>
  );
}
/** Shows which policy a new order would get. */
function Preview() {
  const config = useReturnsConfig();
  const [categoryId, category] = useState('');
  const [productId, product] = useState('');
  const [sellerId, seller] = useState('');
  if (!config.data) return <Wait query={config} />;
  const { policies, categories, products, sellers, settings } = config.data;
  // Category ids contain their path, so the parents can be read from the id.
  const parts = categoryId.replace(/^cat-/, '').split('--');
  const categoryIds = categoryId
    ? parts.map((_, i) => 'cat-' + parts.slice(0, parts.length - i).join('--'))
    : [];
  const result = resolvePolicy(
    policies,
    { productId, categoryIds, sellerId },
    todayKey() + 'T23:59:59.999Z',
    settings.defaultPolicyId,
  );
  return (
    <Panel title="Preview policy resolution">
      <div className="cu-fields">
        <Select title="Product" value={productId} set={product} options={products} empty="Any" />
        <Select
          title="Category"
          value={categoryId}
          set={category}
          options={categories}
          empty="Any"
        />
        <Select title="Seller" value={sellerId} set={seller} options={sellers} empty="Any" />
      </div>
      <p role="status">
        {result
          ? 'A new order would use ' +
            result.name +
            ' (' +
            result.code +
            '), scope ' +
            result.scope +
            '.'
          : 'No active policy applies.'}{' '}
        The return settings of the product can shorten the windows.
      </p>
    </Panel>
  );
}
