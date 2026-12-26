import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Facts, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { money, sum } from '../../orders/shared/domain';
import { Records } from '../../payments/shared/UI';
import {
  root,
  type EligibilityInput,
  type Evidence,
  type OrderChoice,
  type Reason,
  type Resolution,
} from '../shared/domain';
import {
  useEligibility,
  useOrderChoices,
  usePickupOptions,
  useReturnsConfig,
  useSend,
} from '../shared/service';
import { EligibilityPanel, EvidenceInput, EvidenceList, Go, Product } from '../shared/UI';

const steps = [
  'Order',
  'Items',
  'Eligibility',
  'Reason',
  'Evidence',
  'Resolution',
  'Pickup',
  'Review',
];
export default function Create() {
  const [params] = useSearchParams();
  const order = params.get('order') ?? '';
  const [search, find] = useState(order || (params.get('customer') ?? ''));
  const [step, go] = useState(0);
  const [token] = useState(() => crypto.randomUUID());
  const [group, choose] = useState<OrderChoice>();
  const [units, count] = useState<Record<string, number>>({});
  const [reason, why] = useState<Reason>('Product Defective');
  const [resolution, resolve] = useState<Resolution>('Refund');
  const [skus, swap] = useState<Record<string, string>>({});
  const [description, describe] = useState('');
  const [notes, write] = useState('');
  const [exception, authorize] = useState('');
  const [evidence, attach] = useState<Evidence[]>([]);
  const committed = useRef(false);
  const list = useOrderChoices(order && search === order ? { order } : { search });
  const config = useReturnsConfig();
  const send = useSend();
  const nav = useNavigate();

  const items = group?.items.filter((i) => units[i.itemId] > 0) ?? [];
  const lines = items.map((i) => ({ itemId: i.itemId, quantity: units[i.itemId] }));
  const input: EligibilityInput | null =
    group && lines.length && step > 1
      ? { orderId: group.id, sellerOrderId: group.sellerOrderId, lines, reason, resolution }
      : null;
  const check = useEligibility(input);
  const site = config.data?.settings.returnWarehouseId ?? '';
  const pickup = usePickupOptions(step > 5 ? (group?.id ?? '') : '', site);
  if (!config.data) return <Wait query={config} />;
  const { settings, warehouses } = config.data;
  const e = check.data;
  const allowed = !!e && !check.isFetching && (e.eligible || e.exemptible);
  const cleared =
    !!e && !check.isFetching && (e.eligible || (e.exemptible && exception.trim().length > 2));
  const ready = [
    !!group,
    items.length > 0 &&
      group!.items.every((i) => {
        const n = units[i.itemId];
        return Number.isInteger(n) && n >= 0 && n <= i.remaining;
      }),
    // Time and policy problems can be solved by another reason, resolution or an exception.
    !!e && !check.isFetching && (allowed || step === 2),
    description.trim().length > 2,
    !e?.evidence || evidence.length > 0,
    allowed && (resolution !== 'Exchange' || items.every((i) => skus[i.itemId])),
    true,
    cleared && !send.isPending,
  ][step];
  function save() {
    if (!group) return;
    send.mutate(
      {
        action: 'create',
        draft: {
          token,
          orderId: group.id,
          sellerOrderId: group.sellerOrderId,
          lines,
          reason,
          description,
          notes,
          resolution,
          exchangeSkus: resolution === 'Exchange' ? skus : {},
          evidence,
          exception,
        },
      },
      {
        onSuccess: ({ id }) => {
          committed.current = true;
          void nav(root + 'requests/' + id, { replace: true });
        },
      },
    );
  }
  return (
    <Page
      title="Create mock return"
      description="Records a customer request. Stock and money do not change."
      actions={<Go to="requests">Cancel</Go>}
    >
      <UnsavedWarning dirty={!!group} pending={send.isPending} committed={committed} />
      <div className="cu-line">
        {steps.map((name, i) => (
          <Button
            key={name}
            size="sm"
            disabled={i > step}
            aria-current={i === step ? 'step' : undefined}
            variant={i === step ? 'default' : 'outline'}
            onClick={() => go(i)}
          >
            {i + 1}. {name}
          </Button>
        ))}
      </div>
      {step === 0 && (
        <Panel title="Select a delivered seller order">
          <label className="cu-search">
            Find an order
            <input
              type="search"
              placeholder="Order, customer name or code"
              value={search}
              onChange={(x) => find(x.target.value)}
            />
          </label>
          {!list.data || list.error ? (
            <Wait query={list} />
          ) : (
            <Records
              columns={['Order', 'Customer', 'Seller', 'Delivered items', 'Payment', 'Select']}
              empty="No delivered order matches. Deliver an order in Shipping Management first. Imported orders are read-only."
              rows={list.data.map((g) => {
                const active = g.sellerOrderId === group?.sellerOrderId;
                const left = sum(g.items, (i) => i.remaining);
                return {
                  id: g.sellerOrderId,
                  cells: [
                    g.id + ' · ' + g.sellerOrderId,
                    g.customer,
                    g.store,
                    g.items.map((i) => i.name + ' × ' + i.delivered).join(', '),
                    g.method,
                    <Button
                      key="b"
                      size="sm"
                      disabled={!left}
                      variant={active ? 'default' : 'outline'}
                      aria-pressed={active}
                      onClick={() => {
                        choose(g);
                        count(Object.fromEntries(g.items.map((i) => [i.itemId, 0])));
                        swap({});
                      }}
                    >
                      {active ? 'Selected' : left ? 'Select' : 'Nothing left'}
                    </Button>,
                  ],
                };
              })}
            />
          )}
        </Panel>
      )}
      {step === 1 && group && (
        <Panel title={'Items from ' + group.store}>
          {group.items.map((i) => (
            <div key={i.itemId} className="cu-line justify-between border-b pb-3">
              <Product
                item={i}
                detail={
                  i.delivered +
                  ' delivered, ' +
                  i.used +
                  ' already in returns, ' +
                  i.remaining +
                  ' left'
                }
              />
              <label>
                Units to return
                <input
                  type="number"
                  min={0}
                  max={i.remaining}
                  value={Number.isNaN(units[i.itemId]) ? '' : units[i.itemId]}
                  onChange={(x) => count({ ...units, [i.itemId]: x.target.valueAsNumber })}
                />
              </label>
            </div>
          ))}
          <p>One request holds the items of one seller order.</p>
        </Panel>
      )}
      {step > 1 && step !== 4 && step !== 6 && (!e || check.error) && <Wait query={check} />}
      {step === 2 && e && (
        <>
          <EligibilityPanel result={e} />
          <p>
            The checks run again for the reason and the resolution that you choose, and once more
            when the request is saved.
          </p>
        </>
      )}
      {step === 3 && (
        <Panel title="Reason">
          <div className="cu-fields">
            <Select
              title="Return reason"
              empty=""
              value={reason}
              set={(x) => why(x as Reason)}
              options={settings.reasons}
            />
          </div>
          <label>
            Description
            <textarea value={description} onChange={(x) => describe(x.target.value)} />
          </label>
          <label>
            Internal notes (optional)
            <textarea value={notes} onChange={(x) => write(x.target.value)} />
          </label>
        </Panel>
      )}
      {step === 4 && (
        <Panel title={'Evidence · ' + (e?.evidence ? 'required by the policy' : 'optional')}>
          <EvidenceInput value={evidence} set={attach} />
        </Panel>
      )}
      {step === 5 && group && (
        <Panel title="Resolution">
          <div className="cu-fields">
            <Select
              title="Requested resolution"
              empty=""
              value={resolution}
              set={(x) => resolve(x as Resolution)}
              options={[
                'Refund',
                ...(settings.replacements && settings.sameSku ? ['Replacement'] : []),
                ...(settings.replacements && settings.exchange ? ['Exchange'] : []),
              ]}
            />
            {resolution === 'Exchange' &&
              items.map((i) => (
                <Select
                  key={i.itemId}
                  title={'New variant for ' + i.sku}
                  empty="Choose a variant"
                  value={skus[i.itemId]}
                  set={(x) => swap({ ...skus, [i.itemId]: x })}
                  options={i.exchanges.map((x) => ({
                    id: x.id,
                    name: x.name + ' · ' + x.available + ' available',
                  }))}
                />
              ))}
          </div>
          {e && <p>Estimated refund value: {money(e.estimate)}.</p>}
          {e && !e.eligible && (
            <p role="alert">
              {e.exemptible
                ? 'The policy does not allow this. You can continue with an authorized exception at the review step.'
                : 'This request cannot be created. Go back to the eligibility step to see why.'}
            </p>
          )}
        </Panel>
      )}
      {step === 6 && group && (
        <Panel title="Reverse pickup">
          <Facts
            data={{
              'Pickup address (order snapshot)': group.address,
              'Return warehouse': warehouses.find((w) => w.id === site)?.name ?? 'Not configured',
            }}
          />
          {!pickup.data || pickup.error ? (
            <Wait query={pickup} />
          ) : (
            <Records
              columns={['Partner', 'Service', 'Transit', 'Estimated reverse cost']}
              empty="No active partner collects returns at this address. The request can still be created."
              rows={pickup.data.map((o) => ({
                id: o.partnerId + o.service,
                cells: [
                  o.partner,
                  o.service,
                  o.days ? o.days + ' days' : 'Same day',
                  money(o.cost),
                ],
              }))}
            />
          )}
          <p>The pickup is scheduled after the approval.</p>
        </Panel>
      )}
      {step === 7 && group && e && (
        <>
          <Panel title="Review">
            {items.map((i) => (
              <div key={i.itemId} className="cu-line justify-between">
                <Product item={i} />
                <strong>× {units[i.itemId]}</strong>
              </div>
            ))}
            <Facts
              data={{
                Order: group.id,
                'Seller order': group.sellerOrderId,
                Customer: group.customer,
                Seller: group.store,
                Reason: reason,
                Description: description,
                Resolution: resolution,
                'Estimated refund value': money(e.estimate),
              }}
            />
            <EvidenceList list={evidence} />
          </Panel>
          {!e.eligible && (
            <Panel title="Authorized exception">
              <p role="alert">
                This request is outside the policy. Give the reason for the exception.
              </p>
              <label>
                Exception reason
                <input value={exception} onChange={(x) => authorize(x.target.value)} />
              </label>
            </Panel>
          )}
        </>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        {step > 0 && (
          <Button variant="outline" onClick={() => go(step - 1)}>
            Back
          </Button>
        )}
        {step < 7 ? (
          <Button disabled={!ready} onClick={() => go(step + 1)}>
            Next
          </Button>
        ) : (
          <Button disabled={!ready} onClick={save}>
            {send.isPending ? 'Saving…' : 'Submit return request'}
          </Button>
        )}
      </div>
    </Page>
  );
}
