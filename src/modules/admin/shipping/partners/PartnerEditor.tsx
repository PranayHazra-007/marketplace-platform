import { useParams } from 'react-router-dom';
import { Fields, Panel, Wait } from '../../customers/shared/UI';
import {
  partnerSchema,
  partnerTypes,
  services,
  windows,
  type Config,
  type PartnerInput,
} from '../shared/domain';
import { Editor } from '../shared/Editor';
import { join, parts } from '../shared/format';
import { useShippingConfig } from '../shared/service';
import { Checks } from '../shared/UI';

const blank: PartnerInput = {
  id: '',
  name: '',
  code: '',
  logo: '',
  type: 'Third-party',
  hybrid: false,
  description: '',
  contact: '',
  email: '',
  phone: '',
  services: ['Standard Delivery'],
  zoneIds: [],
  pins: [],
  cod: true,
  reverse: true,
  maximumGrams: 30000,
  maximumCm: 120,
  divisor: 5000,
  trackingPrefix: '',
  pickupWindow: windows[0],
  deliveryWindow: '09:00 - 20:00',
  active: true,
};
/** The editable text of the PIN list, and units the administrator reads. */
const view = ({ pins, maximumGrams, maximumCm, divisor, ...p }: PartnerInput) => ({
  ...p,
  pinRules: join(pins),
  'maximumWeight(g)': maximumGrams,
  'maximumSide(cm)': maximumCm,
  volumetricDivisor: divisor,
});
type Draft = ReturnType<typeof view>;
const build = (d: Draft) => ({
  ...d,
  pins: parts(d.pinRules),
  maximumGrams: d['maximumWeight(g)'],
  maximumCm: d['maximumSide(cm)'],
  divisor: d.volumetricDivisor,
});
export default function PartnerEditor() {
  const { id } = useParams();
  const config = useShippingConfig();
  if (!config.data) return <Wait query={config} />;
  const partner = config.data.partners.find((p) => p.id === id);
  if (id && !partner)
    return (
      <Wait query={{ error: Error('Shipping partner not found.'), refetch: config.refetch }} />
    );
  return <Form key={id} partner={partner ?? blank} config={config.data} />;
}
function Form({ partner, config }: { partner: PartnerInput; config: Config }) {
  return (
    <Editor
      title={partner.id ? 'Edit ' + partner.name : 'Create shipping partner'}
      description="Never enter real API keys, passwords or webhook secrets."
      back={partner.id ? 'partners/' + partner.id : 'partners'}
      initial={view(partner)}
      schema={partnerSchema}
      build={build}
      command={(data) => ({ action: 'partner', data })}
    >
      {(d, set) => (
        <>
          <Panel title="Profile">
            <Fields
              data={d}
              set={set}
              keys={[
                'name',
                'code',
                'logo',
                'type',
                'description',
                'contact',
                'email',
                'phone',
                'hybrid',
                'active',
              ]}
              choices={{ type: partnerTypes }}
            />
            <p>
              Logo is up to three letters. A hybrid partner can also use platform delivery agents.
            </p>
          </Panel>
          <Panel title="Coverage">
            <Checks
              title="Services"
              options={services}
              value={d.services}
              set={(v) => set({ ...d, services: v as PartnerInput['services'] })}
            />
            <Checks
              title="Shipping zones"
              options={config.zones}
              value={d.zoneIds}
              set={(zoneIds) => set({ ...d, zoneIds })}
              note="No selected zone means every zone."
            />
            <Fields data={d} set={set} keys={['pinRules', 'cod', 'reverse']} />
            <p>
              Separate PIN rules with commas: 700001, the prefix 700, or the range 700001-700099. No
              rule means every PIN code.
            </p>
          </Panel>
          <Panel title="Limits and windows">
            <Fields
              data={d}
              set={set}
              keys={[
                'maximumWeight(g)',
                'maximumSide(cm)',
                'volumetricDivisor',
                'trackingPrefix',
                'pickupWindow',
                'deliveryWindow',
              ]}
              choices={{ pickupWindow: windows }}
            />
          </Panel>
        </>
      )}
    </Editor>
  );
}
