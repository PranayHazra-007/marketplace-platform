import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Menu, Metrics, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import {
  fundingOf,
  homeOf,
  kindOf,
  root,
  views,
  type Benefit,
  type PromotionDetail,
  type View,
} from './domain';
import { when } from './format';
import { sections } from './sections';
import { useRecord } from './service';
import { Countdown, Go, Meter, Tabs } from './UI';
import { usePromotionActions } from './use-ask';

const share = (n: number, whole: number) => (whole ? Math.round((1000 * n) / whole) / 10 : null);
function ruleFacts(b: Benefit): Record<string, string | number> {
  switch (b.type) {
    case 'Percentage':
      return {
        Discount: b.rate / 100 + '%',
        'Maximum discount': b.maximum ? money(b.maximum) : 'No maximum',
      };
    case 'Fixed Amount':
      return { 'Amount off': money(b.amount) };
    case 'Tiered':
      return {
        Basis: b.basis,
        Method: b.method,
        'Maximum discount': b.maximum ? money(b.maximum) : 'No maximum',
        ...Object.fromEntries(
          b.tiers.map((t, i) => [
            'Tier ' + (i + 1),
            'From ' +
              (b.basis === 'Order value' ? money(t.from) : t.from + ' units') +
              ': ' +
              t.rate / 100 +
              '%',
          ]),
        ),
      };
    case 'Flash Sale':
      return { SKUs: b.items.length, 'Units per customer': b.customerUnits || 'No limit' };
    case 'Buy X Get Y':
      return {
        Rule: 'Buy ' + b.buy + ' get ' + b.get,
        Reward:
          b.reward === 'Free'
            ? 'Free'
            : b.reward === 'Percentage'
              ? b.value / 100 + '% off'
              : money(b.value) + ' off each',
        'Applications per order': b.applications || 'No limit',
      };
    case 'Free Shipping':
      return {
        'Most discount': b.maximum ? money(b.maximum) : 'Whole customer charge',
        Services: b.services.join(', ') || 'Every service',
      };
  }
}

/** The record page that every submodule shares. Tabs belong to the record, not to the module. */
export default function PromotionDetails({ view }: { view?: View }) {
  const { id = '' } = useParams();
  const q = useRecord('promotions', id);
  const [params, set] = useSearchParams();
  const { dialog, actions } = usePromotionActions(view);
  if (!q.data) return <Wait query={q} />;
  const x = q.data;
  const { promotion: p } = x;
  if (view && !views[view](p))
    return (
      <Page title="Not in this section" description={p.name + ' belongs to another section.'}>
        <Go to={homeOf(p) + '/' + p.id}>Open it in {sections[homeOf(p)].title}</Go>
      </Page>
    );
  const tabs = [
    'Overview',
    'Rules',
    'Eligibility',
    ...(p.benefit.type === 'Flash Sale' ? ['Units'] : []),
    'Usage',
    'Budget and funding',
    ...(p.approval !== 'Not required' ? ['Review'] : []),
    'Activity',
  ];
  const tab = tabs.find((t) => t === params.get('tab')) ?? tabs[0];
  const home = view ?? homeOf(p);
  const context = {
    status: x.status,
    configured: p.status,
    approval: p.approval,
    code: p.code,
    name: p.name,
    view: home,
    canDelete: p.status === 'Draft' && !x.redemptions.length ? '1' : '',
  };
  return (
    <Page
      title={p.name}
      description={kindOf(p) + ' · ' + (p.code || 'Automatic') + ' · ' + p.id}
      actions={
        <>
          {p.status !== 'Archived' && <Go to={home + '/' + p.id + '/edit'}>Edit</Go>}
          <Menu actions={actions({ id: p.id, context })} />
        </>
      }
    >
      <div className="cu-line">
        {badge(x.status)}
        {p.status !== x.status && <span>Configured: {p.status}</span>}
        <Countdown from={p.from} to={p.to} />
      </div>
      <Tabs
        label="Promotion record"
        names={tabs}
        value={tab}
        set={(t) => set({ tab: t }, { replace: true })}
      />
      {tab === 'Overview' && (
        <>
          <Metrics
            data={{
              Redemptions: x.performance.redemptions,
              Reserved: x.performance.reserved,
              Customers: x.performance.customers,
              Orders: x.performance.orders,
              'Discount given': money(x.performance.discount),
              'Assisted order value': money(x.performance.orderValue),
            }}
          />
          <Panel title="Details">
            <Facts
              data={{
                Name: p.name,
                Code: p.code || 'Automatic',
                Description: p.description,
                Activation: p.activation,
                Owner: p.owner,
                Campaign: x.names[p.campaignId] ?? 'None',
                Starts: when(p.from, p.timeZone),
                Ends: when(p.to, p.timeZone),
                'Time zone': p.timeZone,
                Funding: fundingOf(p),
                Priority: p.priority,
                Combination: p.stacking + (p.exclusiveGroup ? ' · group ' + p.exclusiveGroup : ''),
                Notes: p.notes,
                Created: when(p.createdAt) + ' by ' + p.createdBy,
                Updated: when(p.updatedAt),
              }}
            />
            <p>
              Assisted order value is the value of orders that used this promotion. It is not extra
              revenue.
            </p>
          </Panel>
        </>
      )}
      {tab === 'Rules' && (
        <Panel title="Discount rules">
          <Facts
            data={{
              Type: p.benefit.type,
              ...ruleFacts(p.benefit),
              'Minimum order amount': money(p.minimumAmount),
              'Minimum units': p.minimumQuantity || 'None',
              'Most discounted units per order': p.maximumQuantity || 'No limit',
            }}
          />
        </Panel>
      )}
      {tab === 'Eligibility' && <Eligibility x={x} />}
      {tab === 'Units' && p.benefit.type === 'Flash Sale' && (
        <Panel title="Units on sale">
          <Records
            columns={[
              'SKU',
              'Regular price',
              'Sale price',
              'Units on sale',
              'Used',
              'Reserved',
              'Remaining',
            ]}
            rows={p.benefit.items.map((i) => {
              const used = x.skuUnits[i.skuId] ?? 0;
              return {
                id: i.skuId,
                cells: [
                  x.names[i.skuId] ?? i.skuId,
                  money(i.original),
                  money(i.price),
                  i.quota,
                  used,
                  x.reservedUnits[i.skuId] ?? 0,
                  Math.max(0, i.quota - used),
                ],
              };
            })}
          />
          <p>
            The quota counts promotional units. It does not reserve stock in Inventory Management.
          </p>
        </Panel>
      )}
      {tab === 'Usage' && (
        <Panel title="Redemptions">
          <Records
            columns={['Redemption', 'Customer', 'Order', 'Discount', 'Status', 'Date']}
            empty="This promotion has not been used."
            rows={x.redemptions.map((r) => ({
              id: r.id,
              cells: [
                <Link key="r" className="underline" to={root + 'usage-history/' + r.id}>
                  {r.id}
                </Link>,
                r.customer,
                r.orderId ? (
                  <Link key="o" className="underline" to={'/admin/orders/list/' + r.orderId}>
                    {r.orderId}
                  </Link>
                ) : (
                  '—'
                ),
                money(r.discount + r.shipping),
                badge(r.status),
                when(r.redeemedAt || r.reservedAt),
              ],
            }))}
          />
          <Go to={'usage-history?promotionId=' + p.id}>Open usage history</Go>
        </Panel>
      )}
      {tab === 'Budget and funding' && (
        <>
          <Panel title="Limits">
            <Facts
              data={{
                'Total usage': p.totalLimit
                  ? x.used + ' of ' + p.totalLimit
                  : x.used + ' (no limit)',
                'Per customer': p.customerLimit || 'No limit',
                'Discounted units': p.maximumUnits
                  ? x.units + ' of ' + p.maximumUnits
                  : x.units + ' (no limit)',
                Budget: p.budget
                  ? money(x.spent) + ' of ' + money(p.budget)
                  : money(x.spent) + ' (no limit)',
                'Remaining budget': p.budget ? money(Math.max(0, p.budget - x.spent)) : 'No limit',
              }}
            />
            <div className="cu-line">
              <span>Usage</span>
              <Meter value={share(x.used, p.totalLimit)} label="Usage used" />
              <span>Budget</span>
              <Meter value={share(x.spent, p.budget)} label="Budget used" />
            </div>
          </Panel>
          <Panel title="Funding">
            <Facts
              data={{
                Source: fundingOf(p),
                'Platform share': p.platformShare / 100 + '%',
                'Platform paid': money(x.performance.platform),
                'Seller paid': money(x.performance.seller),
                'Commission treatment': p.commission,
              }}
            />
            <p>
              Refunds, returns and cancellations give money back to the budget in the same shares.
            </p>
          </Panel>
        </>
      )}
      {tab === 'Review' && (
        <Panel title="Review">
          <Facts
            data={{
              Approval: p.approval,
              'Approved by': p.approvedBy || '—',
              'Review note': p.reviewNote || '—',
            }}
          />
          <p>Seller-submitted offers are simulated records. No seller panel exists yet.</p>
        </Panel>
      )}
      {tab === 'Activity' && (
        <Panel title="Activity history">
          <Records
            columns={['Event', 'Reference', 'Details', 'Before', 'After', 'By', 'Date']}
            empty="No activity recorded."
            rows={x.activity.map((a) => ({
              id: a.id,
              cells: [
                a.type,
                a.reference,
                a.description || '—',
                a.previous || '—',
                a.next || '—',
                a.by,
                when(a.date),
              ],
            }))}
          />
        </Panel>
      )}
      {dialog}
    </Page>
  );
}
function Eligibility({ x }: { x: PromotionDetail }) {
  const e = x.promotion.eligibility;
  const named = (ids: string[]) => ids.map((id) => x.names[id] ?? id).join(', ') || 'Any';
  return (
    <Panel title="Who and what qualifies">
      <Facts
        data={{
          Products: named(e.productIds),
          SKUs: named(e.skuIds),
          Categories: named(e.categoryIds),
          Brands: named(e.brandIds),
          Sellers: named(e.sellerIds),
          'Excluded products': named(e.excludedProductIds),
          'Excluded SKUs': named(e.excludedSkuIds),
          Groups: named(e.groupIds),
          Segments: named(e.segmentIds),
          'Loyalty tiers': named(e.tierIds),
          Customers: named(e.customerIds),
          'First order only': e.firstOrder,
          'New customers only': e.newCustomer,
          'Payment methods': e.methods.join(', ') || 'Any',
          Zones: named(e.zoneIds),
        }}
      />
      <Button asChild variant="outline">
        <Link to={root + 'overview/simulator?promotionId=' + x.promotion.id}>
          Preview eligibility
        </Link>
      </Button>
    </Panel>
  );
}
