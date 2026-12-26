import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Facts, Fields, Page, Panel, Photo, Wait } from '../../customers/shared/UI';
import { address, money, sum } from '../../orders/shared/domain';
import { Records } from '../../payments/shared/UI';
import {
  packageSchema,
  packageTypes,
  root,
  volumetric,
  weight,
  type CheckInput,
  type EligibleTask,
  type Fulfillment,
  type Parcel,
  type Service,
} from '../shared/domain';
import { useAvailability, useFulfillments, useSend, useShippingConfig } from '../shared/service';
import { Go, QuotePanel } from '../shared/UI';

const steps = ['Order', 'Fulfillment', 'Packages', 'Address', 'Shipping partner', 'Review'];
type Box = { size: Parcel; counts: Record<string, number> };
type Units = Record<string, number>;
const chosen = (group: Fulfillment, units: Units) => group.tasks.filter((t) => units[t.id] > 0);
/** Product weight and size are the suggestion. The administrator can correct both. */
function suggest(tasks: EligibleTask[], units: Units): Parcel {
  const max = (side: 'length' | 'width') => Math.max(...tasks.map((t) => t.size?.[side] ?? 20));
  return {
    type: 'Box',
    grams: Math.max(1, Math.round(sum(tasks, (t) => units[t.id] * (t.grams ?? 500)))),
    length: max('length'),
    width: max('width'),
    height: Math.min(
      200,
      sum(tasks, (t) => units[t.id] * (t.size?.height ?? 5)),
    ),
    fragile: false,
  };
}
export default function Create() {
  const [params] = useSearchParams();
  const order = params.get('order') ?? '';
  const [search, find] = useState(order);
  const [step, go] = useState(0);
  const [token] = useState(() => crypto.randomUUID());
  const [group, choose] = useState<Fulfillment>();
  const [units, count] = useState<Units>({});
  const [boxes, pack] = useState<Box[]>([]);
  const [picked, pick] = useState('');
  const list = useFulfillments(order && search === order ? { order } : { search });
  const config = useShippingConfig();
  const send = useSend();
  const nav = useNavigate();
  const committed = useRef(false);

  const tasks = group ? chosen(group, units) : [];
  // One box always holds everything, so its counts need no typing.
  const filled = boxes.length === 1 ? [{ ...boxes[0], counts: units }] : boxes;
  const to = group?.address;
  const input: CheckInput | null =
    group && to && step > 2
      ? {
          warehouseId: group.warehouseId,
          pin: to.pin,
          country: to.country,
          city: to.city,
          state: to.state,
          partnerId: '',
          service: '',
          method: group.method,
          value: sum(tasks, (t) => Math.floor((t.value * units[t.id]) / t.quantity)),
          packages: boxes.map((b) => b.size),
        }
      : null;
  const check = useAvailability(input);
  if (!config.data) return <Wait query={config} />;
  const s = config.data.settings;
  const options = check.data?.options ?? [];
  const keyOf = (o: { partnerId: string; service: string }) => o.partnerId + '|' + o.service;
  const option =
    options.find((o) => keyOf(o) === picked) ??
    options.find((o) => o.partnerId === s.defaultPartnerId && o.service === s.defaultService);
  const partner = config.data.partners.find((p) => p.id === option?.partnerId);
  const partial =
    !!group && group.tasks.some((t) => (units[t.id] ?? 0) < t.quantity) && !s.partialShipments;
  const wrong = [
    ...filled.flatMap((b, i) => {
      const r = packageSchema.safeParse(b.size);
      const name = 'Package ' + (i + 1) + ': ';
      if (!r.success)
        return [name + r.error.issues[0].path.join('.') + ' ' + r.error.issues[0].message];
      return tasks.some((t) => b.counts[t.id] > 0) ? [] : [name + 'add at least one unit.'];
    }),
    ...tasks
      .filter((t) => sum(filled, (b) => b.counts[t.id] || 0) !== units[t.id])
      .map((t) => t.sku + ': the packages must hold exactly ' + units[t.id] + ' units.'),
  ];
  const ready = [
    !!group,
    tasks.length > 0 &&
      !partial &&
      tasks.every((t) => Number.isInteger(units[t.id]) && units[t.id] <= t.quantity),
    !wrong.length,
    !!to && !!check.data?.serviceable && !check.isFetching,
    !!option && !check.isFetching,
    !!option && !check.isFetching,
  ][step];
  function next() {
    if (step === 1) pack([{ size: suggest(tasks, units), counts: {} }]);
    go(step + 1);
  }
  function save(draft: boolean) {
    if (!group || !option) return;
    send.mutate(
      {
        action: 'create',
        draft: {
          token,
          orderId: group.orderId,
          sellerOrderId: group.sellerOrderId,
          warehouseId: group.warehouseId,
          partnerId: option.partnerId,
          service: option.service as Service,
          draft,
          packages: filled.map((b) => ({
            ...b.size,
            lines: tasks
              .filter((t) => b.counts[t.id] > 0)
              .map((t) => ({ taskId: t.id, quantity: b.counts[t.id] })),
          })),
        },
      },
      {
        onSuccess: ({ id }) => {
          committed.current = true;
          void nav(root + 'shipments/' + id, { replace: true });
        },
      },
    );
  }
  const line = (t: EligibleTask) => (
    <>
      <Photo row={{ id: t.id, image: t.image, index: t.index, values: { Product: t.name } }} />
      <div className="min-w-0 flex-1">
        <strong>{t.name}</strong>
        <p>
          {[t.sku, t.variant, t.id, t.stage].filter(Boolean).join(' · ')} · {t.quantity} units left
        </p>
      </div>
    </>
  );
  return (
    <Page
      title="Create shipment"
      description="Uses stock that Order Management already reserved. No courier is contacted."
      actions={<Go to="shipments">Cancel</Go>}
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
        <Panel title="Select seller order and warehouse">
          <label className="cu-search">
            Find an eligible order
            <input
              type="search"
              placeholder="Order, customer name or code"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          {!list.data || list.error ? (
            <Wait query={list} />
          ) : (
            <Records
              columns={['Order', 'Customer', 'Seller', 'Warehouse', 'Items', 'Payment', 'Select']}
              empty="No order has reserved items without a shipment. Confirm and allocate an order in Order Management first."
              rows={list.data.map((g) => {
                const active =
                  g.sellerOrderId === group?.sellerOrderId && g.warehouseId === group.warehouseId;
                return {
                  id: g.sellerOrderId + g.warehouseId,
                  cells: [
                    g.orderId + ' · ' + g.sellerOrderId,
                    g.customer,
                    g.store,
                    g.warehouse,
                    g.tasks.map((t) => t.name + ' × ' + t.quantity).join(', '),
                    g.method,
                    <Button
                      key="b"
                      size="sm"
                      variant={active ? 'default' : 'outline'}
                      aria-pressed={active}
                      onClick={() => {
                        choose(g);
                        count(Object.fromEntries(g.tasks.map((t) => [t.id, t.quantity])));
                        pick('');
                      }}
                    >
                      {active ? 'Selected' : 'Select'}
                    </Button>,
                  ],
                };
              })}
            />
          )}
        </Panel>
      )}
      {step === 1 && group && (
        <Panel title={'Items in ' + group.warehouse}>
          {group.tasks.map((t) => (
            <div key={t.id} className="cu-line border-b pb-3">
              {line(t)}
              <label>
                Units to ship
                <input
                  type="number"
                  min={0}
                  max={t.quantity}
                  value={Number.isNaN(units[t.id]) ? '' : units[t.id]}
                  onChange={(e) => count({ ...units, [t.id]: e.target.valueAsNumber })}
                />
              </label>
            </div>
          ))}
          <p>
            {partial
              ? 'Partial shipments are disabled in Shipping Settings. Ship every unit.'
              : 'Enter 0 to leave an item for a later shipment.'}
          </p>
        </Panel>
      )}
      {step === 2 && (
        <>
          {boxes.map((b, i) => {
            const set = (patch: Partial<Box>) =>
              pack(boxes.map((x, n) => (n === i ? { ...x, ...patch } : x)));
            return (
              <Panel key={i} title={'Package ' + (i + 1) + ' of ' + boxes.length}>
                <Fields
                  data={{
                    type: b.size.type,
                    'weight(g)': b.size.grams,
                    'length(cm)': b.size.length,
                    'width(cm)': b.size.width,
                    'height(cm)': b.size.height,
                    fragile: b.size.fragile,
                  }}
                  keys={['type', 'weight(g)', 'length(cm)', 'width(cm)', 'height(cm)', 'fragile']}
                  choices={{ type: packageTypes }}
                  set={(d) =>
                    set({
                      size: {
                        type: d.type,
                        grams: d['weight(g)'],
                        length: d['length(cm)'],
                        width: d['width(cm)'],
                        height: d['height(cm)'],
                        fragile: d.fragile,
                      },
                    })
                  }
                />
                <p>
                  Volumetric weight at ÷{s.divisor}: {weight(volumetric(b.size, s.divisor) || 0)}. A
                  partner divisor can change it.
                </p>
                {boxes.length > 1 && (
                  <>
                    <div className="cu-fields">
                      {tasks.map((t) => (
                        <label key={t.id}>
                          {t.sku} units
                          <input
                            type="number"
                            min={0}
                            max={units[t.id]}
                            value={b.counts[t.id] || 0}
                            onChange={(e) =>
                              set({ counts: { ...b.counts, [t.id]: Number(e.target.value) } })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <div className="cu-line">
                      <Button
                        variant="outline"
                        onClick={() => pack(boxes.filter((_, n) => n !== i))}
                      >
                        Remove package
                      </Button>
                    </div>
                  </>
                )}
              </Panel>
            );
          })}
          {wrong.length > 0 && (
            <ul role="alert">
              {wrong.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {s.multiPackage && boxes.length < 20 && (
            <div className="cu-line">
              <Button
                variant="outline"
                onClick={() => pack([...filled, { size: suggest(tasks, units), counts: {} }])}
              >
                Add package
              </Button>
            </div>
          )}
        </>
      )}
      {step === 3 && group && (
        <Panel title="Pickup and delivery">
          <Facts
            data={{
              From: group.warehouse + ', ' + group.warehouseAddress,
              'To (order snapshot)': address(to ?? null),
              Payment: group.method,
            }}
          />
          <p>Later changes to the customer profile do not change this address.</p>
        </Panel>
      )}
      {step > 2 && (!check.data || check.error) && <Wait query={check} />}
      {step === 3 && check.data && (
        <Panel title={check.data.serviceable ? 'Serviceable' : 'Not serviceable'}>
          <Facts
            data={{
              Zone: check.data.zone || 'No zone',
              'Cash on Delivery': check.data.cod ? 'Available' : 'Not available',
              Partners: new Set(options.map((o) => o.partnerId)).size,
            }}
          />
          {check.data.reason && <p role="alert">{check.data.reason}</p>}
          <Go to="serviceability">PIN code rules</Go>
        </Panel>
      )}
      {step === 4 && check.data && (
        <Panel title="Choose a partner and service">
          <Records
            columns={['Partner', 'Service', 'Expected', 'Carrier cost', 'Rate charge', 'Select']}
            rows={options.map((o) => ({
              id: keyOf(o),
              cells: [
                o.partner,
                o.service,
                o.days ? o.days + ' days' : 'Same day',
                money(o.quote.carrier),
                money(o.quote.customer),
                <Button
                  key="b"
                  size="sm"
                  variant={o === option ? 'default' : 'outline'}
                  aria-pressed={o === option}
                  onClick={() => pick(keyOf(o))}
                >
                  {o === option ? 'Selected' : 'Select'}
                </Button>,
              ],
            }))}
          />
          {check.data.excluded.map((x, i) => (
            <p key={i}>
              {x.partner}: {x.reason}
            </p>
          ))}
        </Panel>
      )}
      {step > 3 && option && (
        <div className="cu-pair">
          {step === 5 && group && (
            <Panel title="Review">
              <Facts
                data={{
                  Order: group.orderId,
                  'Seller order': group.sellerOrderId,
                  Customer: group.customer,
                  Seller: group.store,
                  Warehouse: group.warehouse,
                  Address: address(to ?? null),
                  Payment: group.method,
                  Packages: filled.length,
                }}
              />
              {tasks.map((t) => (
                <div key={t.id} className="cu-line">
                  {line(t)}
                  <strong>× {units[t.id]}</strong>
                </div>
              ))}
              <p>
                The customer already agreed the shipping charge in the order. The rate charge is for
                comparison only.
              </p>
            </Panel>
          )}
          <Panel title={option.partner}>
            <Facts
              data={{
                Service: option.service,
                'Estimated days': option.days,
                'Pickup window': partner?.pickupWindow ?? '',
                'Delivery window': partner?.deliveryWindow ?? '',
                'COD support': !!partner?.cod,
                'Reverse support': !!partner?.reverse,
              }}
            />
          </Panel>
          <QuotePanel title="Estimated charges" quote={option.quote} />
        </div>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        {step > 0 && (
          <Button variant="outline" onClick={() => go(step - 1)}>
            Back
          </Button>
        )}
        {step < 5 ? (
          <Button disabled={!ready} onClick={next}>
            Continue
          </Button>
        ) : (
          <>
            <Button disabled={!ready || send.isPending} onClick={() => save(false)}>
              {send.isPending ? 'Saving…' : 'Create shipment'}
            </Button>
            <Button
              variant="outline"
              disabled={!ready || send.isPending}
              onClick={() => save(true)}
            >
              Save draft
            </Button>
          </>
        )}
      </div>
    </Page>
  );
}
