import { Controller, useFormContext } from 'react-hook-form';
import { Panel } from '../../customers/shared/UI';
import { Picker } from '../../promotions/shared/UI';
import { Area, Check, DateTime, Sel, Text } from '../shared/components/fields';
import { DestinationField } from '../shared/components/Destination';
import { EntryEditor } from '../shared/components/EntryEditor';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import { promoKinds, type Config, type PromoSection } from '../shared/types/domain';

const blank = (): PromoSection => ({
  name: '',
  kind: 'Flash Sale',
  campaignId: '',
  promotionIds: [],
  bannerIds: [],
  productCollectionId: '',
  title: '',
  text: '',
  ctaLabel: '',
  cta: { type: 'None', ref: '' },
  countdown: false,
  layout: 'Banner with products',
  policy: 'Hide when unavailable',
  from: '',
  to: '',
});
function Body({ config }: { config: Config }) {
  const { control } = useFormContext();
  return (
    <>
      <Panel title="Section">
        <div className="cu-fields">
          <Text name="name" label="Section name" maxLength={120} />
          <Sel name="kind" label="Type" options={promoKinds} />
          <Text name="title" label="Section title" maxLength={120} />
          <Sel
            name="layout"
            label="Layout"
            options={['Banner with products', 'Split banner', 'Offer cards']}
          />
          <Sel
            name="policy"
            label="When the offer is unavailable"
            options={['Hide when unavailable', 'Show as unavailable']}
            note="An expired, paused or exhausted offer is never shown as available."
          />
          <Sel
            name="campaignId"
            label="Campaign"
            options={[
              { id: '', name: 'No campaign' },
              ...config.campaigns.map((c) => ({ id: c.id, name: c.name })),
            ]}
          />
          <Sel
            name="productCollectionId"
            label="Product collection"
            options={[
              { id: '', name: 'None' },
              ...config.entries
                .filter((e) => e.kind === 'product-collection' && e.status !== 'Archived')
                .map((e) => ({ id: e.id, name: e.title })),
            ]}
          />
          <DateTime name="from" label="Show from" zone={config.settings.timeZone} />
          <DateTime name="to" label="Show until" zone={config.settings.timeZone} />
        </div>
        <Check name="countdown" label="Show a countdown to the end of the offer" />
        <p>The countdown uses the end time of the linked promotion, not a date typed here.</p>
        <Area name="text" label="Supporting text" rows={2} maxLength={300} />
        <Text name="ctaLabel" label="Button label" maxLength={40} />
        <DestinationField name="cta" label="Button destination" />
      </Panel>
      <Panel title="Linked offers and banners">
        <Controller
          control={control}
          name="promotionIds"
          render={({ field }) => (
            <Picker
              title="Promotions"
              value={field.value as string[]}
              set={field.onChange}
              options={config.promotions.map((p) => ({
                id: p.id,
                name: p.code ? p.code + ' · ' + p.name : p.name,
                detail: p.type + ' · ' + p.status,
              }))}
              note="Coupons are linked, never copied."
            />
          )}
        />
        <OrderedPicker
          name="bannerIds"
          title="Banners"
          options={config.entries
            .filter((e) => e.kind === 'banner' && e.status !== 'Archived')
            .map((e) => ({ id: e.id, name: e.title, detail: e.status }))}
        />
      </Panel>
    </>
  );
}
export default function PromoSectionEditor() {
  return (
    <EntryEditor kind="promo-section" noun="promotional section" blank={blank}>
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
