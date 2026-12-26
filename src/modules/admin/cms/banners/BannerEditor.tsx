import { useFormContext } from 'react-hook-form';
import { Panel } from '../../customers/shared/UI';
import { Area, Colour, DateTime, DeviceChecks, Num, Sel, Text } from '../shared/components/fields';
import { DestinationField } from '../shared/components/Destination';
import { EntryEditor } from '../shared/components/EntryEditor';
import { MediaField } from '../shared/components/MediaPicker';
import { aspects, placements, type Config } from '../shared/types/domain';
import { BannerLive, bannerBlank } from './BannerParts';

const size = (c: Config, placement: string) =>
  placement === 'Homepage Hero'
    ? c.settings.recommended.hero
    : placement === 'Header Announcement Bar'
      ? c.settings.recommended.announcement
      : placement === 'Category Page'
        ? c.settings.recommended.category
        : c.settings.recommended.promo;
function Body({ config }: { config: Config }) {
  const { watch } = useFormContext();
  const placement = watch('placement') as string;
  const zone = config.settings.timeZone;
  return (
    <>
      <Panel title="General information">
        <div className="cu-fields">
          <Text name="name" label="Banner name" maxLength={120} />
          <Text
            name="code"
            label="Banner code"
            note="Capital letters, digits and hyphens. Unique."
          />
          <Sel name="placement" label="Placement" options={placements} />
          <Sel
            name="campaignId"
            label="Campaign"
            options={[
              { id: '', name: 'No campaign' },
              ...config.campaigns.map((c) => ({ id: c.id, name: c.name })),
            ]}
          />
        </div>
      </Panel>
      <Panel title="Media">
        <p>
          Recommended size for this placement: {size(config, placement)} pixels. Images over{' '}
          {config.settings.maxImageMb} MB are refused.
        </p>
        <div className="cu-fields">
          <MediaField name="desktopImage" label="Desktop image" />
          <MediaField
            name="tabletImage"
            label="Tablet image"
            note="Optional. The desktop image is used when empty."
          />
          <MediaField name="mobileImage" label="Mobile image" note="Optional." />
        </div>
        <div className="cu-fields">
          <Text
            name="alt"
            label="Image alt text"
            maxLength={200}
            note={config.settings.requireAlt ? 'Required to publish.' : 'Recommended.'}
          />
          <Num name="focal.x" label="Focal point, horizontal (%)" />
          <Num
            name="focal.y"
            label="Focal point, vertical (%)"
            note="The part of the image that stays visible when it is cropped."
          />
        </div>
      </Panel>
      <Panel title="Content">
        <div className="cu-fields">
          <Text name="heading" label="Main heading" maxLength={120} />
          <Text name="subtitle" label="Supporting text" maxLength={160} />
          <Text name="ctaLabel" label="Button label" maxLength={40} />
          <Sel name="textPosition" label="Text position" options={['Left', 'Center', 'Right']} />
          <Sel name="textAlign" label="Text alignment" options={['Left', 'Center', 'Right']} />
        </div>
        <Area name="description" label="Description" maxLength={400} rows={2} />
        <DestinationField name="cta" label="Button destination" />
      </Panel>
      <Panel title="Appearance">
        <div className="cu-fields">
          <Colour name="background" label="Background colour" />
          <Colour name="textColor" label="Text colour" />
          <Colour name="overlayColor" label="Overlay colour" />
          <Num name="overlayOpacity" label="Overlay opacity (%)" note="0 to 90." />
          <Sel name="fit" label="Image fit" options={['Cover', 'Contain']} />
          <Sel name="aspect" label="Aspect ratio" options={aspects} />
        </div>
      </Panel>
      <Panel title="Schedule and visibility">
        <div className="cu-fields">
          <DateTime name="from" label="Start" zone={zone} note={'Time zone: ' + zone} />
          <DateTime name="to" label="End" zone={zone} />
          <Num name="order" label="Display order" />
        </div>
        <DeviceChecks name="devices" />
      </Panel>
    </>
  );
}
export default function BannerEditor() {
  return (
    <EntryEditor
      kind="banner"
      noun="banner"
      blank={bannerBlank}
      live={(v, c) => <BannerLive values={v} config={c} />}
    >
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
