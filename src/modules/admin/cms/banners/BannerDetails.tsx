import { Thumb } from '../shared/components/Thumb';
import { EntryDetails } from '../shared/components/EntryDetails';
import { when } from '../shared/utils/time';
import { Panel } from '../../customers/shared/UI';
import type { Banner } from '../shared/types/domain';

export default function BannerDetails() {
  return (
    <EntryDetails
      kind="banner"
      facts={(d) => {
        const b = d.entry.draft as Banner;
        return {
          Name: d.entry.title,
          Code: d.entry.key,
          Placement: b.placement,
          Heading: b.heading || '—',
          Subtitle: b.subtitle || '—',
          Button: b.ctaLabel ? b.ctaLabel + ' → ' + b.cta.type : '—',
          Devices: b.devices.join(', '),
          Starts: b.from ? when(b.from) : 'Immediately',
          Ends: b.to ? when(b.to) : 'No end',
          'Display order': b.order,
          'Alt text': b.alt || '—',
        };
      }}
      aside={(d) => {
        const b = d.entry.draft as Banner;
        return (
          <Panel title="Images">
            <div className="cu-line">
              {[
                ['Desktop', b.desktopImage],
                ['Tablet', b.tabletImage],
                ['Mobile', b.mobileImage],
              ].map(([n, v]) => (
                <div key={n} className="grid gap-1">
                  <Thumb value={v} size={120} alt={b.alt} />
                  <small>
                    {n}
                    {v ? '' : ': not set'}
                  </small>
                </div>
              ))}
            </div>
          </Panel>
        );
      }}
    />
  );
}
