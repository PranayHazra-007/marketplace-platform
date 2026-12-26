import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useCallback, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { resolveProductImage } from '@/modules/admin/products/utils/product-media';
import { RenderProvider } from '../renderers/context';
import type { Device } from '../types/domain';

/** The admin host of the shared renderers. Links stay inert and images come from the browser store. */
export function AdminRender({ device, children }: { device?: Device; children: ReactNode }) {
  const resolveImage = useCallback((ref: string) => resolveProductImage(ref), []);
  return (
    <RenderProvider value={{ device, resolveImage, preview: true }}>{children}</RenderProvider>
  );
}
const widths: Record<Device, number> = { Desktop: 1280, Tablet: 820, Mobile: 390 };
const icons = { Desktop: Monitor, Tablet: Tablet, Mobile: Smartphone };
export function DeviceBar({ device, set }: { device: Device; set: (d: Device) => void }) {
  return (
    <div className="cu-line" role="group" aria-label="Preview device">
      {(['Desktop', 'Tablet', 'Mobile'] as const).map((d) => {
        const I = icons[d];
        return (
          <Button
            key={d}
            size="sm"
            type="button"
            variant={device === d ? 'default' : 'outline'}
            aria-pressed={device === d}
            onClick={() => set(d)}
          >
            <I /> {d}
          </Button>
        );
      })}
    </div>
  );
}
/** A fixed-width frame. The width is what the renderers react to, so the layout is the real one. */
export function Frame({
  device,
  children,
  label = 'Administrative preview, not the live storefront',
}: {
  device: Device;
  children: ReactNode;
  label?: string;
}) {
  return (
    <div>
      <p role="note" style={{ fontSize: 12, color: 'var(--muted-foreground)', marginBottom: 6 }}>
        {label}
      </p>
      <div className="cu-scroll" style={{ background: 'var(--subtle)', padding: 12 }}>
        <div
          style={{
            width: widths[device],
            maxWidth: '100%',
            margin: '0 auto',
            background: 'var(--background)',
            color: 'var(--foreground)',
            borderRadius: 8,
            overflow: 'hidden',
            boxShadow: '0 1px 6px rgba(0,0,0,.12)',
          }}
        >
          <AdminRender device={device}>{children}</AdminRender>
        </div>
      </div>
    </div>
  );
}
export const frameWidth = widths;
