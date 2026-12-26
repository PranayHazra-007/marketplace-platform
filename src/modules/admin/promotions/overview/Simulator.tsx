import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { paymentMethods } from '../../dashboard/types';
import { Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { useRows } from '../../customers/shared/service';
import { money } from '../../orders/shared/domain';
import type { CartInput } from '../shared/domain';
import { EvaluationView } from '../shared/Evaluation';
import { toIso, toLocal } from '../shared/format';
import { usePromotionConfig, useSimulation } from '../shared/service';
import { Go } from '../shared/UI';

const zone = 'Asia/Kolkata';
/** Prices a cart with the real engine. It reserves nothing and changes nothing. */
export default function Simulator() {
  const config = usePromotionConfig();
  const [params] = useSearchParams();
  const [search, find] = useState('');
  const customers = useRows({ resource: 'customers', filters: { search } });
  const [customerId, setCustomer] = useState('');
  const [lines, setLines] = useState<{ skuId: string; quantity: number }[]>([]);
  const [codes, setCodes] = useState('');
  const [automatic, setAutomatic] = useState(true);
  const [zoneId, setZone] = useState('zone-kolkata');
  const [method, setMethod] = useState<CartInput['method']>('UPI');
  const [at, setAt] = useState(toLocal(new Date().toISOString(), zone));
  const [pick, setPick] = useState('');
  const [cart, run] = useState<CartInput | null>(null);
  const sim = useSimulation(cart);
  if (!config.data) return <Wait query={config} />;
  const skus = config.data.products
    .filter((p) => p.sellable)
    .flatMap((p) => p.skus.filter((k) => k.available > 0).map((k) => ({ ...k, name: p.name })));
  const wanted = params.get('promotionId') ?? '';
  const target = config.data.promotions.find((p) => p.id === wanted);
  const ready = !!customerId && lines.length > 0;
  return (
    <Page
      title="Promotion simulator"
      description="Prices a cart with the checkout engine. No stock, reservation, redemption or order is created."
      actions={<Go to="overview">Overview</Go>}
    >
      {target && (
        <p role="status">
          Showing why {target.name} ({target.status}) applies or not, even when it is not active.
        </p>
      )}
      <Panel title="Cart">
        <div className="cu-fields">
          <label>
            Find a customer
            <input type="search" value={search} onChange={(e) => find(e.target.value)} />
          </label>
          <Select
            title="Customer"
            empty="Select customer"
            value={customerId}
            set={setCustomer}
            options={(customers.data?.rows ?? []).map((r) => ({
              id: r.id,
              name: r.values.Customer + ' · ' + r.id,
            }))}
          />
          <Select
            title="Add a SKU"
            empty="Choose a product"
            value={pick}
            set={(id) => {
              if (id && !lines.some((l) => l.skuId === id))
                setLines([...lines, { skuId: id, quantity: 1 }]);
              setPick('');
            }}
            options={skus.map((k) => ({
              id: k.id,
              name:
                k.name +
                ' · ' +
                k.code +
                ' · ' +
                money(k.price) +
                ' · ' +
                k.available +
                ' in stock',
            }))}
          />
          <label>
            Coupon codes
            <input
              type="text"
              value={codes}
              placeholder="WELCOME10, FREESHIP"
              onChange={(e) => setCodes(e.target.value)}
            />
          </label>
          <Select
            title="Delivery zone"
            empty=""
            value={zoneId}
            set={setZone}
            options={config.data.zones}
          />
          <Select
            title="Payment method"
            empty=""
            value={method}
            set={(m) => setMethod(m as CartInput['method'])}
            options={paymentMethods}
          />
          <label>
            Evaluation time (Asia/Kolkata)
            <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
          <label className="cu-check">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(e) => setAutomatic(e.target.checked)}
            />{' '}
            Apply automatic discounts
          </label>
        </div>
        {lines.map((l) => {
          const k = skus.find((x) => x.id === l.skuId);
          return (
            <div className="cu-line" key={l.skuId}>
              <span>{k ? k.name + ' · ' + k.code : l.skuId}</span>
              <label>
                Quantity
                <input
                  type="number"
                  min={1}
                  max={k?.available}
                  value={l.quantity}
                  onChange={(e) =>
                    setLines(
                      lines.map((x) => (x === l ? { ...x, quantity: e.target.valueAsNumber } : x)),
                    )
                  }
                />
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLines(lines.filter((x) => x !== l))}
              >
                Remove
              </Button>
            </div>
          );
        })}
        <div className="cu-line">
          <Button
            disabled={!ready}
            onClick={() =>
              run({
                customerId,
                lines: lines.map((l) => ({
                  ...l,
                  quantity: Number.isFinite(l.quantity) && l.quantity > 0 ? l.quantity : 1,
                })),
                coupons: codes.split(/[\s,]+/).filter(Boolean),
                automatic,
                method,
                zoneId,
                service: '',
                shipping: null,
                at: toIso(at, zone) || new Date().toISOString(),
                promotionId: wanted,
              })
            }
          >
            Simulate
          </Button>
          {!ready && <span>Choose a customer and at least one product.</span>}
        </div>
      </Panel>
      {cart &&
        (sim.error ? (
          <Wait query={sim} />
        ) : !sim.data ? (
          <Wait query={sim} />
        ) : (
          <EvaluationView e={sim.data.evaluation} carrier={sim.data.carrier} />
        ))}
    </Page>
  );
}
