import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Fields, Panel, Select } from '../../customers/shared/UI';
import { paymentMethods } from '../../dashboard/types';
import { money } from '../../orders/shared/domain';
import { badge, toMinor } from '../../payments/shared/format';
import { Breakdown, Records } from '../../payments/shared/UI';
import { checkSchema, services, type CheckInput, type Config, type Service } from './domain';
import { useAvailability } from './service';
import { QuotePanel } from './UI';

/** Asks the mock provider which partners can deliver, and at what cost. */
export function Checker({ config, title }: { config: Config; title: string }) {
  const [form, set] = useState({
    pin: '700001',
    'orderValue(INR)': 999,
    'weight(g)': 1200,
    'length(cm)': 40,
    'width(cm)': 30,
    'height(cm)': 20,
  });
  const [scope, choose] = useState({
    warehouseId: config.warehouses[0]?.id ?? '',
    partnerId: '',
    service: '' as Service | '',
    method: paymentMethods[0] as CheckInput['method'],
  });
  const [input, run] = useState<CheckInput | null>(null);
  const [shown, show] = useState(0);
  const parsed = checkSchema.safeParse({
    ...scope,
    pin: form.pin.trim(),
    country: 'India',
    city: '',
    state: '',
    value: toMinor(form['orderValue(INR)']),
    packages: [
      {
        type: 'Box',
        grams: form['weight(g)'],
        length: form['length(cm)'],
        width: form['width(cm)'],
        height: form['height(cm)'],
        fragile: false,
      },
    ],
  });
  const q = useAvailability(input);
  const d = q.data;
  const option = d?.options[shown] ?? d?.options[0];
  return (
    <>
      <Panel title={title}>
        <form
          className="cu"
          onSubmit={(e) => {
            e.preventDefault();
            show(0);
            if (parsed.success) run(parsed.data);
          }}
        >
          <div className="cu-fields">
            <Select
              title="From warehouse"
              empty=""
              value={scope.warehouseId}
              set={(warehouseId) => choose({ ...scope, warehouseId })}
              options={config.warehouses}
            />
            <Select
              title="Partner"
              empty="Any partner"
              value={scope.partnerId}
              set={(partnerId) => choose({ ...scope, partnerId })}
              options={config.partners}
            />
            <Select
              title="Service"
              empty="Any service"
              value={scope.service}
              set={(service) => choose({ ...scope, service: service as Service | '' })}
              options={services}
            />
            <Select
              title="Payment method"
              empty=""
              value={scope.method}
              set={(method) => choose({ ...scope, method: method as CheckInput['method'] })}
              options={paymentMethods}
            />
          </div>
          <Fields data={form} set={set} keys={Object.keys(form) as (keyof typeof form)[]} />
          {!parsed.success && (
            <p role="alert">
              {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
            </p>
          )}
          <div className="cu-line">
            <Button type="submit" disabled={!parsed.success || q.isFetching}>
              {q.isFetching ? 'Checking…' : 'Check delivery'}
            </Button>
          </div>
        </form>
        <p>
          Results use the configured demonstration rules only. They do not describe real courier
          coverage or prices.
        </p>
        {q.error && <p role="alert">{q.error.message}</p>}
      </Panel>
      {d && (
        <div className="cu-pair">
          <Breakdown
            title={d.serviceable ? 'Serviceable' : 'Not serviceable'}
            data={{
              Zone: d.zone || 'No zone',
              'Available partners': new Set(d.options.map((o) => o.partnerId)).size,
              'COD available': d.cod ? 'Yes' : 'No',
              'Reverse delivery': d.reverse ? 'Yes' : 'No',
              ...(d.reason ? { Reason: d.reason } : {}),
            }}
          />
          {option && (
            <QuotePanel title={option.partner + ' · ' + option.service} quote={option.quote} />
          )}
        </div>
      )}
      {d && (
        <Panel title="Delivery options">
          <Records
            columns={['Partner', 'Service', 'Days', 'Carrier cost', 'Customer charge', 'Result']}
            rows={[
              ...d.options.map((o, i) => ({
                id: o.partnerId + o.service,
                cells: [
                  o.partner,
                  o.service,
                  o.days,
                  money(o.quote.carrier),
                  money(o.quote.customer),
                  <Button key="b" size="sm" variant="outline" onClick={() => show(i)}>
                    {o === option ? 'Shown above' : 'Show breakdown'}
                  </Button>,
                ],
              })),
              ...d.excluded.map((x, i) => ({
                id: 'x' + i,
                cells: [
                  x.partner,
                  '—',
                  '—',
                  '—',
                  '—',
                  <span key="r">
                    {badge('Unavailable')} {x.reason}
                  </span>,
                ],
              })),
            ]}
          />
        </Panel>
      )}
    </>
  );
}
