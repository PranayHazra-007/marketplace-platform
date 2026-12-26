import { useParams } from 'react-router-dom';
import { todayKey } from '../../dashboard/utils/dates';
import { Fields, Panel, Select, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { rupees, toMinor } from '../../payments/shared/format';
import {
  rateQuote,
  rateSchema,
  rateTypes,
  resolveRate,
  services,
  type Config,
  type Rate,
  type RateInput,
} from '../shared/domain';
import { Editor } from '../shared/Editor';
import { convert } from '../shared/format';
import { useShippingConfig } from '../shared/service';
import { QuotePanel } from '../shared/UI';

const amounts = [
  'base',
  'additional',
  'perKm',
  'minimum',
  'maximum',
  'express',
  'remote',
  'cod',
  'freeAbove',
] as const;
const blank = (): RateInput => ({
  id: '',
  name: '',
  partnerId: '',
  service: '',
  warehouseId: '',
  zoneId: '',
  type: 'Weight-based Rate',
  base: 5000,
  includedGrams: 500,
  slabGrams: 500,
  additional: 2000,
  perKm: 0,
  valueBasisPoints: 0,
  minimum: 0,
  maximum: 0,
  express: 4000,
  remote: 5000,
  cod: 3000,
  taxBasisPoints: 1800,
  freeAbove: 0,
  from: todayKey(),
  to: '',
  priority: 100,
  active: true,
});
/** Amounts are rupees and percentages here. The store keeps paise and basis points. */
const view = (r: RateInput) => {
  const x = convert(r, amounts, rupees);
  return {
    ...x,
    baseCharge: x.base,
    'includedWeight(g)': r.includedGrams,
    'weightSlab(g)': r.slabGrams,
    additionalPerSlab: x.additional,
    chargePerKm: x.perKm,
    'orderValue(%)': r.valueBasisPoints / 100,
    minimumCharge: x.minimum,
    maximumCharge: x.maximum,
    expressSurcharge: x.express,
    remoteSurcharge: x.remote,
    codFee: x.cod,
    'mockTax(%)': r.taxBasisPoints / 100,
    freeShippingAbove: x.freeAbove,
  };
};
type Draft = ReturnType<typeof view>;
const build = (d: Draft) => ({
  ...d,
  base: toMinor(d.baseCharge),
  includedGrams: d['includedWeight(g)'],
  slabGrams: d['weightSlab(g)'],
  additional: toMinor(d.additionalPerSlab),
  perKm: toMinor(d.chargePerKm),
  valueBasisPoints: toMinor(d['orderValue(%)']),
  minimum: toMinor(d.minimumCharge),
  maximum: toMinor(d.maximumCharge),
  express: toMinor(d.expressSurcharge),
  remote: toMinor(d.remoteSurcharge),
  cod: toMinor(d.codFee),
  taxBasisPoints: toMinor(d['mockTax(%)']),
  freeAbove: toMinor(d.freeShippingAbove),
});
export default function RateEditor() {
  const { id } = useParams();
  const config = useShippingConfig();
  if (!config.data) return <Wait query={config} />;
  const rate = config.data.rates.find((r) => r.id === id);
  if (id && !rate)
    return <Wait query={{ error: Error('Shipping rate not found.'), refetch: config.refetch }} />;
  return <Form key={id} rate={rate} config={config.data} />;
}
function Form({ rate, config }: { rate?: RateInput; config: Config }) {
  return (
    <Editor
      title={rate ? 'Edit ' + rate.name : 'Create shipping rate'}
      description="Shipments keep the charges they were created with."
      back="rates"
      initial={view(rate ?? blank())}
      schema={rateSchema}
      build={build}
      command={(data) => ({ action: 'rate', data })}
    >
      {(d, set, data) => (
        <>
          <Panel title="Rule">
            <Fields
              data={d}
              set={set}
              keys={['name', 'type', 'priority', 'from', 'to', 'active']}
              choices={{ type: rateTypes }}
            />
            <div className="cu-fields">
              <Select
                title="Partner"
                empty="Any partner"
                value={d.partnerId}
                set={(partnerId) => set({ ...d, partnerId })}
                options={config.partners}
              />
              <Select
                title="Zone"
                empty="Any zone"
                value={d.zoneId}
                set={(zoneId) => set({ ...d, zoneId })}
                options={config.zones}
              />
              <Select
                title="Service"
                empty="Any service"
                value={d.service}
                set={(service) => set({ ...d, service: service as RateInput['service'] })}
                options={services}
              />
              <Select
                title="Origin warehouse"
                empty="Any warehouse"
                value={d.warehouseId}
                set={(warehouseId) => set({ ...d, warehouseId })}
                options={config.warehouses}
              />
            </div>
          </Panel>
          <Panel title="Charges in INR">
            <Fields
              data={d}
              set={set}
              keys={[
                'baseCharge',
                ...(d.type === 'Flat Rate'
                  ? []
                  : (['includedWeight(g)', 'weightSlab(g)', 'additionalPerSlab'] as const)),
                ...(d.type === 'Distance-based Mock Rate' ? (['chargePerKm'] as const) : []),
                ...(d.type === 'Order Value-based Rate' ? (['orderValue(%)'] as const) : []),
                'minimumCharge',
                'maximumCharge',
              ]}
            />
          </Panel>
          <Panel title="Surcharges and tax">
            <Fields
              data={d}
              set={set}
              keys={[
                'expressSurcharge',
                'remoteSurcharge',
                'codFee',
                'mockTax(%)',
                'freeShippingAbove',
              ]}
            />
            <p>
              Enter 0 for no maximum. A COD fee or free-shipping threshold of 0 uses the value from
              Shipping Settings.
            </p>
          </Panel>
          {data && <Preview data={data} config={config} />}
        </>
      )}
    </Editor>
  );
}
/** Shows the charge for a sample parcel, and whether another saved rate would win. */
function Preview({ data, config }: { data: RateInput; config: Config }) {
  const { settings: s } = config;
  const draft: Rate = { ...data, id: data.id || 'new', createdAt: '', updatedAt: '' };
  const zone = config.zones.find((z) => z.id === data.zoneId) ?? config.zones[0];
  const scope = {
    partnerId: data.partnerId || (config.partners[0]?.id ?? ''),
    service: data.service || s.defaultService,
    warehouseId: data.warehouseId || (config.warehouses[0]?.id ?? ''),
    zoneId: zone?.id ?? '',
  };
  if (!zone) return <p>Create a shipping zone to preview the charge.</p>;
  const winner = resolveRate(
    [...config.rates.filter((r) => r.id !== data.id), draft],
    scope,
    todayKey(),
    s.defaultRateId,
  );
  const quote = rateQuote(
    draft,
    zone,
    {
      packages: [{ type: 'Box', grams: 1200, length: 40, width: 30, height: 20, fragile: false }],
      method: 'Cash on Delivery',
      value: 99900,
      service: scope.service,
    },
    config.partners.find((p) => p.id === scope.partnerId)?.divisor ?? s.divisor,
    s,
  );
  return (
    <div className="cu-pair">
      <Panel title="Which rate applies">
        <p role="status">
          {winner?.id === draft.id
            ? 'This rate applies to the sample below.'
            : (winner?.name ?? 'No rate') + ' applies to the sample instead of this rate.'}
        </p>
        <p>
          Sample: 1.2 kg, 40 × 30 × 20 cm, {money(99900)} Cash on Delivery to {zone.name} by{' '}
          {scope.service}.
        </p>
      </Panel>
      <QuotePanel title="Sample charge with this rate" quote={quote} />
    </div>
  );
}
