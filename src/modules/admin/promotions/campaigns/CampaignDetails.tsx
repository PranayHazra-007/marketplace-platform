import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Facts, Menu, Metrics, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root } from '../shared/domain';
import { when } from '../shared/format';
import { useRecord } from '../shared/service';
import { asks } from '../shared/asks';
import { Countdown, Go, Meter, Tabs } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

const tabs = ['Overview', 'Promotions', 'Performance', 'Schedule', 'Activity'];
export default function CampaignDetails() {
  const { id = '' } = useParams();
  const q = useRecord('campaigns', id);
  const [params, set] = useSearchParams();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { campaign: c, performance: x, promotions } = q.data;
  const tab = tabs.find((t) => t === params.get('tab')) ?? tabs[0];
  const open = c.status !== 'Archived';
  return (
    <Page
      title={c.name}
      description={c.code + ' · ' + c.id}
      actions={
        <>
          {open && <Go to={'campaigns/' + id + '/edit'}>Edit</Go>}
          <Menu
            actions={{
              'Create coupon here': open && 'coupons/create?campaignId=' + id,
              'Create automatic discount here':
                open && 'automatic-discounts/create?campaignId=' + id,
              'Create flash sale here': open && 'flash-sales/create?campaignId=' + id,
              Start: open && c.status !== 'Active' && (() => ask(asks.campaign(id, 'Active'))),
              Pause: c.status === 'Active' && (() => ask(asks.campaign(id, 'Paused'))),
              Archive: open && (() => ask(asks.campaign(id, 'Archived'))),
            }}
          />
        </>
      }
    >
      <div className="cu-line">
        {badge(q.data.status)}
        {c.status !== q.data.status && <span>Configured: {c.status}</span>}
        <Countdown from={c.from} to={c.to} />
      </div>
      <Tabs
        label="Campaign record"
        names={tabs}
        value={tab}
        set={(t) => set({ tab: t }, { replace: true })}
      />
      {tab === 'Overview' && (
        <Panel title="Details">
          <Facts
            data={{
              Name: c.name,
              Code: c.code,
              Description: c.description,
              Starts: when(c.from),
              Ends: when(c.to),
              Budget: c.budget ? money(c.budget) : 'No limit',
              Sellers: c.sellerIds.map((s) => q.data.names[s] ?? s).join(', ') || 'Every seller',
              Categories:
                c.categoryIds.map((s) => q.data.names[s] ?? s).join(', ') || 'Every category',
              'Banner reference': c.banner || '—',
            }}
          />
        </Panel>
      )}
      {tab === 'Promotions' && (
        <Panel title="Promotions">
          <Records
            columns={['Promotion', 'Status', 'Discount used']}
            empty="No promotion belongs to this campaign yet."
            rows={promotions.map((p) => ({
              id: p.id,
              cells: [
                <Link key="n" className="underline" to={root + p.view + '/' + p.id}>
                  {p.name}
                </Link>,
                badge(p.status),
                money(p.spent),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Performance' && (
        <>
          <Metrics
            data={{
              Redemptions: x.redemptions,
              Customers: x.customers,
              Orders: x.orders,
              'Discount given': money(x.discount),
              'Platform-funded': money(x.platform),
              'Seller-funded': money(x.seller),
              'Assisted order value': money(x.orderValue),
            }}
          />
          <Panel title="Budget">
            <div className="cu-line">
              <span>
                {money(q.data.spent)} of {c.budget ? money(c.budget) : 'no limit'}
              </span>
              <Meter
                value={c.budget ? Math.round((1000 * q.data.spent) / c.budget) / 10 : null}
                label="Campaign budget used"
              />
            </div>
            <p>
              Assisted order value is the value of orders that used the campaign. It is not extra
              revenue.
            </p>
          </Panel>
        </>
      )}
      {tab === 'Schedule' && (
        <Panel title="Schedule preview">
          <Records
            columns={['Promotion', 'Starts', 'Ends', 'Inside campaign']}
            empty="No promotion to schedule."
            rows={promotions.map((p) => ({
              id: p.id,
              cells: [
                p.name,
                when(p.from),
                when(p.to),
                p.from >= c.from && p.to <= c.to ? 'Yes' : 'No',
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Activity' && (
        <Panel title="Activity history">
          <Records
            columns={['Event', 'Details', 'Before', 'After', 'By', 'Date']}
            empty="No activity recorded."
            rows={q.data.activity.map((a) => ({
              id: a.id,
              cells: [
                a.type,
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
