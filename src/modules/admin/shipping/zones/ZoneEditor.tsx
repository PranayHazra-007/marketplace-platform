import { useParams } from 'react-router-dom';
import { Fields, Panel, Wait } from '../../customers/shared/UI';
import {
  matchZone,
  services,
  zoneSchema,
  type Config,
  type Zone,
  type ZoneInput,
} from '../shared/domain';
import { Editor } from '../shared/Editor';
import { join, parts } from '../shared/format';
import { useShippingConfig } from '../shared/service';
import { Checks } from '../shared/UI';

const blank: ZoneInput = {
  id: '',
  name: '',
  code: '',
  description: '',
  origins: [],
  country: 'India',
  states: [],
  cities: [],
  pins: [],
  partnerIds: [],
  services: [],
  cod: true,
  remote: false,
  restricted: false,
  distanceKm: 0,
  days: 4,
  priority: 100,
  active: true,
};
const view = ({ states, cities, pins, days, distanceKm, ...z }: ZoneInput) => ({
  ...z,
  stateList: join(states),
  cityList: join(cities),
  pinRules: join(pins),
  estimatedDays: days,
  'mockDistance(km)': distanceKm,
});
type Draft = ReturnType<typeof view>;
const build = (d: Draft) => ({
  ...d,
  states: parts(d.stateList),
  cities: parts(d.cityList),
  pins: parts(d.pinRules),
  days: d.estimatedDays,
  distanceKm: d['mockDistance(km)'],
});
export default function ZoneEditor() {
  const { id } = useParams();
  const config = useShippingConfig();
  if (!config.data) return <Wait query={config} />;
  const zone = config.data.zones.find((z) => z.id === id);
  if (id && !zone)
    return <Wait query={{ error: Error('Shipping zone not found.'), refetch: config.refetch }} />;
  return <Form key={id} zone={zone ?? blank} config={config.data} />;
}
function Form({ zone, config }: { zone: ZoneInput; config: Config }) {
  return (
    <Editor
      title={zone.id ? 'Edit ' + zone.name : 'Create shipping zone'}
      description="Overlapping zones need different priorities."
      back="zones"
      initial={view(zone)}
      schema={zoneSchema}
      build={build}
      command={(data) => ({ action: 'zone', data })}
    >
      {(d, set, data) => (
        <>
          <Panel title="Zone">
            <Fields
              data={d}
              set={set}
              keys={['name', 'code', 'description', 'priority', 'active']}
            />
            <Checks
              title="Origin warehouses"
              options={config.warehouses}
              value={d.origins}
              set={(origins) => set({ ...d, origins })}
              note="No selected warehouse means every warehouse."
            />
          </Panel>
          <Panel title="Destination">
            <Fields data={d} set={set} keys={['country', 'stateList', 'cityList', 'pinRules']} />
            <p>
              Separate values with commas. A PIN rule is a PIN code, a prefix such as 700, or a
              range such as 700001-700099. Leave all three lists empty to cover the whole country.
            </p>
          </Panel>
          <Panel title="Delivery rules">
            <Fields
              data={d}
              set={set}
              keys={['estimatedDays', 'mockDistance(km)', 'cod', 'remote', 'restricted']}
            />
            <Checks
              title="Partners"
              options={config.partners}
              value={d.partnerIds}
              set={(partnerIds) => set({ ...d, partnerIds })}
              note="No selected partner means every partner."
            />
            <Checks
              title="Services"
              options={services}
              value={d.services}
              set={(v) => set({ ...d, services: v as ZoneInput['services'] })}
              note="No selected service means every service of the partner."
            />
          </Panel>
          {data && <Preview data={data} config={config} />}
        </>
      )}
    </Editor>
  );
}
/** Runs the unsaved zone against its own destinations and shows which zone would win. */
function Preview({ data, config }: { data: ZoneInput; config: Config }) {
  const draft: Zone = { ...data, id: data.id || 'new', createdAt: '', updatedAt: '' };
  const zones = [...config.zones.filter((z) => z.id !== data.id), draft];
  const samples = [
    ...data.pins.map((p) => ({ pin: p.slice(0, 6).padEnd(6, '0'), city: '', state: '' })),
    ...data.cities.map((city) => ({ pin: '', city, state: '' })),
    ...data.states.map((state) => ({ pin: '', city: '', state })),
  ].slice(0, 8);
  return (
    <Panel title="Matching preview">
      {!samples.length && <p>This zone matches when no more specific zone does.</p>}
      {samples.map((p, i) => {
        const r = matchZone(zones, {
          ...p,
          country: data.country,
          warehouseId: data.origins[0] ?? '',
        });
        return (
          <p key={i}>
            {p.pin || p.city || p.state}: {r.conflict || (r.zone?.name ?? 'No zone matches')}
          </p>
        );
      })}
    </Panel>
  );
}
