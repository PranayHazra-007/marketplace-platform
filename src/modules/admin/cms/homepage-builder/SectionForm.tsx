import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, FormProvider, useForm, useFormContext } from 'react-hook-form';
import { Panel } from '../../customers/shared/UI';
import { Picker } from '../../promotions/shared/UI';
import { Check, DateTime, DeviceChecks, Num, Sel, Text, Area } from '../shared/components/fields';
import { DestinationField } from '../shared/components/Destination';
import { MediaField } from '../shared/components/MediaPicker';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import { sectionSchema, type Config, type Section } from '../shared/types/domain';

const entries = (c: Config, kind: string) => [
  { id: '', name: 'Choose…' },
  ...c.entries
    .filter((e) => e.kind === kind && e.status !== 'Archived')
    .map((e) => ({ id: e.id, name: e.title + ' (' + e.status + ')' })),
];
function TypeConfig({ type, config }: { type: Section['type']; config: Config }) {
  const { control, watch, setValue } = useFormContext();
  switch (type) {
    case 'hero-slider':
      return <Sel name="config.sliderId" label="Hero slider" options={entries(config, 'slider')} />;
    case 'full-width-banner':
      return <Sel name="config.bannerId" label="Banner" options={entries(config, 'banner')} />;
    case 'split-banner':
      return (
        <OrderedPicker
          name="config.bannerIds"
          title="Banners (up to two)"
          limit={2}
          options={config.entries
            .filter((e) => e.kind === 'banner' && e.status !== 'Archived')
            .map((e) => ({ id: e.id, name: e.title, detail: e.status }))}
        />
      );
    case 'category-grid':
    case 'category-carousel':
      return (
        <Sel
          name="config.collectionId"
          label="Category collection"
          options={entries(config, 'category-collection')}
        />
      );
    case 'featured-products':
    case 'trending-products':
    case 'best-sellers':
    case 'new-arrivals':
    case 'recommendations':
      return (
        <Sel
          name="config.collectionId"
          label="Product collection"
          options={entries(config, 'product-collection')}
          note="The collection decides which products show. Prices and stock are read from the catalogue."
        />
      );
    case 'flash-sale-products':
    case 'promotional-campaign':
      return (
        <Sel
          name="config.promoSectionId"
          label="Promotional section"
          options={entries(config, 'promo-section')}
          note="The offer must be valid in Coupons & Discounts for the section to show."
        />
      );
    case 'brand-showcase':
      return (
        <>
          <Controller
            control={control}
            name="config.brandIds"
            render={({ field }) => (
              <Picker
                title="Brands"
                value={field.value as string[]}
                set={field.onChange}
                options={config.brands.map((b) => ({
                  id: b.id,
                  name: b.name,
                  detail: b.active ? '' : 'inactive',
                }))}
              />
            )}
          />
          <Num name="config.max" label="Most brands shown" />
        </>
      );
    case 'featured-sellers':
      return (
        <Controller
          control={control}
          name="config.sellerIds"
          render={({ field }) => (
            <Picker
              title="Seller stores"
              value={field.value as string[]}
              set={field.onChange}
              options={config.sellers.map((s) => ({
                id: s.id,
                name: s.name,
                detail: s.active ? '' : 'inactive',
              }))}
            />
          )}
        />
      );
    case 'image-text':
      return (
        <>
          <MediaField name="config.image" label="Image" />
          <Text name="config.alt" label="Alt text" />
          <Area name="config.body" label="Text" rows={4} maxLength={800} />
          <Sel name="config.imageSide" label="Image side" options={['Left', 'Right']} />
        </>
      );
    case 'rich-text':
      return (
        <Area
          name="config.html"
          label="Rich text (limited HTML)"
          rows={6}
          note="Scripts, embeds and event handlers are refused."
        />
      );
    case 'benefits':
    case 'testimonials': {
      const items = (watch('config.items') ?? []) as Record<string, string>[];
      const keys = type === 'benefits' ? ['title', 'text'] : ['quote', 'name', 'role'];
      return (
        <div className="grid gap-2">
          {type === 'testimonials' && (
            <p>
              Sample content. It is shown with a label, and it never comes from the Reviews module.
            </p>
          )}
          {items.map((_, i) => (
            <div
              key={i}
              className="grid gap-2"
              style={{ borderBottom: '1px solid var(--border)', paddingBottom: 8 }}
            >
              {type === 'benefits' && (
                <Sel
                  name={'config.items.' + i + '.icon'}
                  label="Icon"
                  options={['Truck', 'Shield', 'Refresh', 'Headset', 'Tag']}
                />
              )}
              {keys.map((k) => (
                <Text
                  key={k}
                  name={'config.items.' + i + '.' + k}
                  label={k[0].toUpperCase() + k.slice(1)}
                />
              ))}
              <button
                type="button"
                className="cu-link"
                onClick={() =>
                  setValue(
                    'config.items',
                    items.filter((_, n) => n !== i),
                    { shouldDirty: true },
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            className="cu-link"
            disabled={items.length >= 6}
            onClick={() =>
              setValue(
                'config.items',
                [
                  ...items,
                  type === 'benefits'
                    ? { icon: 'Tag', title: 'New benefit', text: '' }
                    : { quote: 'Sample quote.', name: 'Sample customer', role: '' },
                ],
                { shouldDirty: true },
              )
            }
          >
            Add an item
          </button>
        </div>
      );
    }
    case 'blog-highlights':
      return (
        <div className="cu-fields">
          <Num name="config.count" label="Articles shown" />
          <Sel
            name="config.categoryId"
            label="Blog category"
            options={[
              { id: '', name: 'All categories' },
              ...config.blogCategories.map((c) => ({ id: c.id, name: c.name })),
            ]}
          />
        </div>
      );
    case 'newsletter':
      return <Text name="config.buttonLabel" label="Button label" />;
    case 'spacer':
      return <Sel name="config.height" label="Height" options={['Small', 'Medium', 'Large']} />;
  }
}
/** The settings of one section. Changes flow up as the form changes, and the same schema as the server checks them. */
export function SectionForm({
  section,
  config,
  onChange,
}: {
  section: Section;
  config: Config;
  onChange: (s: Section) => void;
}) {
  const form = useForm<Section>({
    resolver: zodResolver(sectionSchema as never),
    defaultValues: section,
    mode: 'onChange',
  });
  useEffect(() => {
    const sub = form.watch((v) => onChange(v as Section));
    return () => sub.unsubscribe();
  }, [form, onChange]);
  const zone = config.settings.timeZone;
  return (
    <FormProvider {...form}>
      <form className="cu" noValidate onSubmit={(e) => e.preventDefault()}>
        <Panel title="Content">
          <Text name="name" label="Section name" maxLength={80} />
          <TypeConfig type={section.type} config={config} />
        </Panel>
        <Panel title="Heading">
          <Text name="title" label="Title" maxLength={120} />
          <Text name="subtitle" label="Subtitle" maxLength={160} />
          <Area name="description" label="Description" rows={2} maxLength={400} />
          <Text name="ctaLabel" label="Button label" maxLength={40} />
          <DestinationField name="cta" label="Button destination" />
        </Panel>
        <Panel title="Layout">
          <p>Spacing, width and background use fixed design choices, not free CSS.</p>
          <div className="cu-fields">
            <Sel
              name="spacing"
              label="Section padding"
              options={['None', 'Compact', 'Comfortable', 'Spacious']}
            />
            <Sel
              name="container"
              label="Container width"
              options={['Narrow', 'Default', 'Wide', 'Full width']}
            />
            <Sel
              name="background"
              label="Background"
              options={['Default', 'Muted', 'Primary', 'Dark']}
            />
            <Sel name="align" label="Text alignment" options={['Left', 'Center']} />
            <Num name="columns.desktop" label="Columns on desktop" />
            <Num name="columns.tablet" label="Columns on tablet" />
            <Num name="columns.mobile" label="Columns on mobile" />
          </div>
        </Panel>
        <Panel title="Visibility">
          <Check name="enabled" label="Section enabled" />
          <DeviceChecks name="devices" />
          <div className="cu-fields">
            <DateTime name="from" label="Show from" zone={zone} />
            <DateTime name="to" label="Show until" zone={zone} />
          </div>
        </Panel>
      </form>
    </FormProvider>
  );
}
