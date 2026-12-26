import { Controller, useFormContext } from 'react-hook-form';
import { storefrontHref } from '../utils/destination';
import {
  destinationTypes,
  safeExternal,
  safeInternal,
  type Config,
  type Destination,
} from '../types/domain';
import { Picker, type Choice } from '../../../promotions/shared/UI';
import { useCmsConfig } from '../services/cms-service';

/** Lists the records a destination can point to. The same rules decide what is linkable. */
function options(type: Destination['type'], c: Config): Choice[] {
  const entries = (kind: string) =>
    c.entries
      .filter((e) => e.kind === kind && e.status !== 'Archived')
      .map((e) => ({ id: e.id, name: e.title, detail: e.status }));
  switch (type) {
    case 'Product':
      return c.products.map((p) => ({
        id: p.id,
        name: p.name,
        detail: p.eligible ? '' : 'not published',
      }));
    case 'Product Category':
      return c.categories.map((x) => ({ id: x.id, name: x.name, detail: x.path }));
    case 'Brand':
      return c.brands.map((x) => ({ id: x.id, name: x.name, detail: x.active ? '' : 'inactive' }));
    case 'Seller Store':
      return c.sellers.map((x) => ({ id: x.id, name: x.name, detail: x.active ? '' : 'inactive' }));
    case 'Promotional Campaign':
      return c.campaigns.map((x) => ({ id: x.id, name: x.name, detail: x.status }));
    case 'Product Collection':
      return entries('product-collection');
    case 'CMS Page':
      return entries('page');
    case 'Blog Article':
      return entries('article');
    default:
      return [];
  }
}
/** The path a visitor would reach, or the reason the destination cannot be linked. */
export function describe(d: Destination, c: Config | undefined): { text: string; warn: boolean } {
  if (d.type === 'None') return { text: 'No link', warn: false };
  if (!d.ref) return { text: 'Choose a destination', warn: true };
  if (d.type === 'Internal Route')
    return safeInternal(d.ref)
      ? { text: d.ref, warn: false }
      : { text: 'Use a relative path such as /offers', warn: true };
  if (d.type === 'External URL')
    return !safeExternal(d.ref)
      ? { text: 'Use a full https:// address', warn: true }
      : c?.settings.approvedDomains.length &&
          !c.settings.approvedDomains.some((x) => new URL(d.ref).hostname.endsWith(x))
        ? { text: 'This domain is not on the approved list', warn: true }
        : { text: d.ref + ' (opens in a new tab)', warn: false };
  if (!c) return { text: '…', warn: false };
  const e = c.entries.find((x) => x.id === d.ref);
  const key =
    d.type === 'Product'
      ? c.products.find((p) => p.id === d.ref)?.slug
      : d.type === 'Product Category'
        ? c.categories.find((x) => x.id === d.ref)?.slug
        : d.type === 'Brand'
          ? c.brands.find((x) => x.id === d.ref)?.slug
          : d.type === 'Seller Store'
            ? c.sellers.find((x) => x.id === d.ref)?.slug
            : d.type === 'Promotional Campaign'
              ? c.campaigns.find((x) => x.id === d.ref)?.code.toLowerCase()
              : d.type === 'Product Collection'
                ? e?.id
                : e?.key;
  if (!key) return { text: 'The linked record no longer exists', warn: true };
  const live = e ? e.status === 'Published' : true;
  return {
    text:
      storefrontHref(d.type, key) +
      (live ? '' : ' (not published yet: the link will not work on the storefront)'),
    warn: !live,
  };
}
export function DestinationField({
  name,
  label = 'Destination',
}: {
  name: string;
  label?: string;
}) {
  const { control, formState } = useFormContext();
  const config = useCmsConfig();
  const err = (
    formState.errors as Record<string, { ref?: { message?: string }; message?: string }>
  )[name];
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const d = field.value as Destination;
        const info = describe(d, config.data);
        const known =
          config.data &&
          [
            'Product',
            'Product Category',
            'Brand',
            'Seller Store',
            'Promotional Campaign',
            'Product Collection',
            'CMS Page',
            'Blog Article',
          ].includes(d.type);
        return (
          <fieldset className="grid gap-2" style={{ gridColumn: '1 / -1' }}>
            <legend className="text-sm font-semibold">{label}</legend>
            <label>
              Type
              <select
                value={d.type}
                onChange={(e) => field.onChange({ type: e.target.value, ref: '' })}
              >
                {destinationTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {known && (
              <Picker
                title={d.type}
                options={options(d.type, config.data!)}
                value={d.ref ? [d.ref] : []}
                set={([v]) => field.onChange({ ...d, ref: v ?? '' })}
                limit={1}
              />
            )}
            {(d.type === 'Internal Route' || d.type === 'External URL') && (
              <label>
                {d.type === 'Internal Route' ? 'Path' : 'Address'}
                <input
                  value={d.ref}
                  placeholder={d.type === 'Internal Route' ? '/offers' : 'https://example.com'}
                  onChange={(e) => field.onChange({ ...d, ref: e.target.value })}
                />
              </label>
            )}
            <small role="status" style={{ color: info.warn ? 'var(--destructive)' : undefined }}>
              {info.text}
            </small>
            {(err?.ref?.message || err?.message) && (
              <small role="alert">{err.ref?.message ?? err.message}</small>
            )}
          </fieldset>
        );
      }}
    />
  );
}
