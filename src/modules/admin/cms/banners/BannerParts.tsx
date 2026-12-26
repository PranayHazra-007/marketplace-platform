import { useState } from 'react';
import { EntryView } from '../shared/renderers/entry';
import { Frame, DeviceBar } from '../shared/components/Preview';
import type { Banner, Config, Device } from '../shared/types/domain';
import type { RBanner } from '../shared/types/storefront';

export const bannerBlank = (config: Config): Banner => ({
  name: '',
  code: '',
  placement: 'Homepage Hero',
  desktopImage: '',
  tabletImage: '',
  mobileImage: '',
  alt: '',
  focal: { x: 50, y: 50 },
  heading: '',
  subtitle: '',
  description: '',
  ctaLabel: '',
  cta: { type: 'None', ref: '' },
  textPosition: 'Left',
  textAlign: 'Left',
  background: '#101a33',
  textColor: '#ffffff',
  overlayColor: '#000000',
  overlayOpacity: config.settings.overlayOpacity,
  fit: 'Cover',
  aspect: config.settings.aspect,
  order: 1,
  devices: ['Desktop', 'Tablet', 'Mobile'],
  from: '',
  to: '',
  campaignId: '',
});
/** Renders the unsaved form values. Only the destination is not resolved, so the button stays inert. */
export function BannerLive({ values, config }: { values: Partial<Banner>; config: Config }) {
  const [device, setDevice] = useState<Device>('Desktop');
  const src = (r?: string) =>
    r?.startsWith('med-') ? (config.media.find((m) => m.id === r)?.ref ?? '') : (r ?? '');
  const v = values as Banner;
  const b: RBanner = {
    id: 'live',
    name: v.name ?? '',
    code: v.code ?? '',
    images: {
      desktop: src(v.desktopImage),
      tablet: src(v.tabletImage || v.desktopImage),
      mobile: src(v.mobileImage || v.tabletImage || v.desktopImage),
    },
    alt: v.alt || config.media.find((m) => m.id === v.desktopImage)?.alt || '',
    focal: v.focal ?? { x: 50, y: 50 },
    heading: v.heading ?? '',
    subtitle: v.subtitle ?? '',
    description: v.description ?? '',
    ctaLabel: v.ctaLabel ?? '',
    cta:
      v.cta && v.cta.type !== 'None'
        ? { href: '#', label: v.ctaLabel, available: true, reason: '', external: false }
        : null,
    textPosition: v.textPosition ?? 'Left',
    textAlign: v.textAlign ?? 'Left',
    background: v.background ?? '#101a33',
    textColor: v.textColor ?? '#ffffff',
    overlayColor: v.overlayColor ?? '#000000',
    overlayOpacity: Number(v.overlayOpacity) || 0,
    fit: v.fit ?? 'Cover',
    aspect: v.aspect ?? '16:5',
    devices: v.devices ?? [],
  };
  return (
    <div className="grid gap-2">
      <DeviceBar device={device} set={setDevice} />
      <Frame device={device}>
        <EntryView kind="banner" resolved={b} />
      </Frame>
    </div>
  );
}
