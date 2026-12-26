import { Trash2, Plus } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Panel } from '../../customers/shared/UI';
import { paymentMethods } from '../../dashboard/types';
import { Checks } from '../../shipping/shared/UI';
import { Area, Check, Sel, Text } from '../shared/components/fields';
import { DestinationField } from '../shared/components/Destination';
import { EntryEditor } from '../shared/components/EntryEditor';
import { MediaField } from '../shared/components/MediaPicker';
import { socials, type Config, type Footer } from '../shared/types/domain';

const blank = (): Footer => ({
  logo: '',
  description: '',
  contact: { address: '', email: '', phone: '', hours: '' },
  layout: 'Four columns',
  mobileAccordion: true,
  columns: [],
  social: [],
  newsletter: { enabled: false, title: '', text: '' },
  paymentMethods: [],
  showPayments: true,
  shippingInfo: '',
  copyright: '© Commerce Demo. Demonstration site.',
});
const uid = () => Math.random().toString(36).slice(2, 8);
function Body({ config }: { config: Config }) {
  const { watch, setValue, control } = useFormContext();
  const columns = (watch('columns') ?? []) as Footer['columns'];
  const social = (watch('social') ?? []) as Footer['social'];
  const putColumns = (n: Footer['columns']) =>
    setValue('columns', n, { shouldDirty: true, shouldValidate: true });
  const swap = (i: number, d: number) => {
    const n = columns.slice();
    [n[i], n[i + d]] = [n[i + d], n[i]];
    putColumns(n);
  };
  const menus = config.entries.filter((e) => e.kind === 'menu' && e.status !== 'Archived');
  return (
    <>
      <Panel title="Brand and contact">
        <MediaField name="logo" label="Brand logo" />
        <Area name="description" label="Brand description" rows={2} maxLength={300} />
        <div className="cu-fields">
          <Text name="contact.address" label="Address" />
          <Text name="contact.email" label="Email" />
          <Text name="contact.phone" label="Phone" />
          <Text name="contact.hours" label="Opening hours" />
        </div>
        <p>
          Use fictional contact details for the demonstration. No contact form or subscription is
          created.
        </p>
      </Panel>
      <Panel title="Layout">
        <div className="cu-fields">
          <Sel
            name="layout"
            label="Footer layout"
            options={['Two columns', 'Three columns', 'Four columns']}
          />
        </div>
        <Check name="mobileAccordion" label="Collapse columns into an accordion on mobile" />
      </Panel>
      <Panel title="Columns">
        {columns.map((c, i) => (
          <div
            key={c.id}
            style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}
            className="grid gap-2"
          >
            <div className="cu-fields">
              <Text name={'columns.' + i + '.title'} label="Column title" maxLength={60} />
              <Sel
                name={'columns.' + i + '.menuId'}
                label="Navigation menu"
                options={[
                  { id: '', name: 'No menu' },
                  ...menus.map((m) => ({ id: m.id, name: m.title })),
                ]}
                note="Menu links and the links below are shown together."
              />
            </div>
            <Check name={'columns.' + i + '.enabled'} label="Show this column" />
            {c.links.map((l, j) => (
              <div
                key={l.id}
                className="grid gap-2"
                style={{ borderLeft: '3px solid var(--border-strong)', paddingLeft: 8 }}
              >
                <Text
                  name={'columns.' + i + '.links.' + j + '.label'}
                  label="Link label"
                  maxLength={60}
                />
                <DestinationField name={'columns.' + i + '.links.' + j + '.destination'} />
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      putColumns(
                        columns.map((x, k) =>
                          k === i ? { ...x, links: x.links.filter((_, m) => m !== j) } : x,
                        ),
                      )
                    }
                  >
                    <Trash2 /> Remove link
                  </Button>
                </div>
              </div>
            ))}
            <div className="cu-line">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  putColumns(
                    columns.map((x, k) =>
                      k === i
                        ? {
                            ...x,
                            links: [
                              ...x.links,
                              {
                                id: uid(),
                                label: 'New link',
                                destination: { type: 'None' as const, ref: '' },
                              },
                            ],
                          }
                        : x,
                    ),
                  )
                }
              >
                <Plus /> Add link
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={i === 0}
                onClick={() => swap(i, -1)}
              >
                Move left
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={i === columns.length - 1}
                onClick={() => swap(i, 1)}
              >
                Move right
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={'Remove column ' + (i + 1)}
                onClick={() => putColumns(columns.filter((_, k) => k !== i))}
              >
                <Trash2 /> Remove column
              </Button>
            </div>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={columns.length >= 6}
            onClick={() =>
              putColumns([
                ...columns,
                { id: uid(), title: 'New column', enabled: true, menuId: '', links: [] },
              ])
            }
          >
            <Plus /> Add column
          </Button>
        </div>
      </Panel>
      <Panel title="Social links, newsletter and payments">
        {social.map((_, i) => (
          <div key={i} className="cu-line">
            <Sel name={'social.' + i + '.network'} label="Network" options={socials} />
            <Text name={'social.' + i + '.url'} label="Address (https)" />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                setValue(
                  'social',
                  social.filter((_, k) => k !== i),
                  { shouldDirty: true },
                )
              }
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={social.length >= 8}
            onClick={() =>
              setValue('social', [...social, { network: 'Instagram', url: 'https://' }], {
                shouldDirty: true,
              })
            }
          >
            <Plus /> Add social link
          </Button>
        </div>
        <p>Social links are plain links. No external service is connected.</p>
        <Check name="newsletter.enabled" label="Show the newsletter section (preview only)" />
        <div className="cu-fields">
          <Text name="newsletter.title" label="Newsletter title" />
          <Text name="newsletter.text" label="Newsletter text" />
        </div>
        <Check name="showPayments" label="Show supported payment methods" />
        <Controller
          control={control}
          name="paymentMethods"
          render={({ field }) => (
            <Checks
              title="Payment methods"
              options={paymentMethods}
              value={field.value as string[]}
              set={field.onChange}
            />
          )}
        />
        <div className="cu-fields">
          <Text name="shippingInfo" label="Shipping and service information" />
          <Text name="copyright" label="Copyright text" />
        </div>
      </Panel>
    </>
  );
}
export default function FooterEditor() {
  return (
    <EntryEditor kind="footer" noun="footer" blank={blank}>
      {({ config }) => <Body config={config} />}
    </EntryEditor>
  );
}
