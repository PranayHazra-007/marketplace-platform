import { Trash2 } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Panel } from '../../customers/shared/UI';
import { Picker } from '../../promotions/shared/UI';
import { Check, DateTime, DeviceChecks, Num, Sel, Text } from '../shared/components/fields';
import { EntryEditor } from '../shared/components/EntryEditor';
import { Thumb } from '../shared/components/Thumb';
import type { Banner, Config, Slider } from '../shared/types/domain';

const blank = (c: Config): Slider => ({
  name: '',
  placement: 'Homepage Hero',
  autoplay: c.settings.autoplay,
  interval: c.settings.interval,
  transition: c.settings.transition,
  arrows: true,
  dots: c.settings.dots,
  pauseOnHover: true,
  height: { desktop: 'Medium', tablet: 'Medium', mobile: 'Short' },
  items: [],
});
function Body({ config }: { config: Config }) {
  const { control, watch, setValue } = useFormContext();
  const items = (watch('items') ?? []) as Slider['items'];
  const banners = config.entries.filter((e) => e.kind === 'banner' && e.status !== 'Archived');
  const put = (next: Slider['items']) =>
    setValue(
      'items',
      next.map((x, i) => ({ ...x, order: i + 1 })),
      { shouldDirty: true, shouldValidate: true },
    );
  const move = (i: number, d: number) => {
    const next = items.slice();
    const [x] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, x);
    put(next);
  };
  const zone = config.settings.timeZone;
  return (
    <>
      <Panel title="Slider">
        <div className="cu-fields">
          <Text name="name" label="Slider name" maxLength={120} />
          <Sel
            name="placement"
            label="Placement"
            options={['Homepage Hero', 'Category Page', 'Campaign Landing Page']}
          />
          <Sel name="transition" label="Transition" options={['Slide', 'Fade']} />
          <Num
            name="interval"
            label="Slide interval (seconds)"
            note="3 to 20. People who prefer reduced motion get no animation."
          />
          <Sel
            name="height.desktop"
            label="Height on desktop"
            options={['Short', 'Medium', 'Tall']}
          />
          <Sel
            name="height.tablet"
            label="Height on tablet"
            options={['Short', 'Medium', 'Tall']}
          />
          <Sel
            name="height.mobile"
            label="Height on mobile"
            options={['Short', 'Medium', 'Tall']}
          />
        </div>
        <div className="cu-line">
          <Check name="autoplay" label="Autoplay" />
          <Check name="arrows" label="Navigation arrows" />
          <Check name="dots" label="Pagination indicators" />
          <Check name="pauseOnHover" label="Pause on hover" />
        </div>
        <p>
          A pause button is always shown when autoplay is on, and the arrow keys move between
          slides.
        </p>
      </Panel>
      <Panel title="Slides">
        <Controller
          control={control}
          name="items"
          render={() => (
            <Picker
              title="Add banners"
              options={banners.map((b) => ({ id: b.id, name: b.title, detail: b.status }))}
              value={[]}
              limit={1}
              note="Choose a banner to add it as a slide."
              set={([id]) =>
                id &&
                !items.some((i) => i.bannerId === id) &&
                put([
                  ...items,
                  {
                    id: 'slide-' + Date.now(),
                    bannerId: id,
                    order: items.length + 1,
                    enabled: true,
                    from: '',
                    to: '',
                    devices: ['Desktop', 'Tablet', 'Mobile'],
                  },
                ])
              }
            />
          )}
        />
        {items.map((it, i) => {
          const banner = banners.find((b) => b.id === it.bannerId);
          const e = config.media;
          void e;
          return (
            <div
              key={it.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 10,
                display: 'grid',
                gap: 8,
              }}
            >
              <div className="cu-line">
                <strong>
                  {i + 1}. {banner?.title ?? it.bannerId + ' (missing)'}
                </strong>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={i === 0}
                  aria-label={'Move slide ' + (i + 1) + ' up'}
                  onClick={() => move(i, -1)}
                >
                  Up
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={i === items.length - 1}
                  aria-label={'Move slide ' + (i + 1) + ' down'}
                  onClick={() => move(i, 1)}
                >
                  Down
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    put([
                      ...items.slice(0, i + 1),
                      { ...it, id: 'slide-' + Date.now() },
                      ...items.slice(i + 1),
                    ])
                  }
                >
                  Duplicate
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={'Remove slide ' + (i + 1)}
                  onClick={() => put(items.filter((_, n) => n !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="cu-fields">
                <Check name={'items.' + i + '.enabled'} label="Enabled" />
                <DateTime name={'items.' + i + '.from'} label="Show from" zone={zone} />
                <DateTime name={'items.' + i + '.to'} label="Show until" zone={zone} />
              </div>
              <DeviceChecks name={'items.' + i + '.devices'} />
            </div>
          );
        })}
        {!items.length && <p>Add at least one enabled slide before publishing.</p>}
      </Panel>
    </>
  );
}
export default function SliderEditor() {
  return (
    <EntryEditor kind="slider" noun="slider" blank={blank}>
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
void Thumb;
export type { Banner };
