import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { Checks } from '../../shipping/shared/UI';
import { Check, Num, Sel, Text } from '../shared/components/fields';
import { MediaField } from '../shared/components/MediaPicker';
import { useCmsConfig, useSend } from '../shared/services/cms-service';
import { aspects, settingsSchema, timeZones, type Settings } from '../shared/types/domain';

const containers = ['Narrow', 'Default', 'Wide', 'Full width'];
const spacings = ['None', 'Compact', 'Comfortable', 'Spacious'];
function Form({ settings }: { settings: Settings }) {
  const form = useForm<Settings>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
    mode: 'onTouched',
  });
  const send = useSend();
  const committed = useRef(false);
  const { control, formState, handleSubmit, reset } = form;
  return (
    <Page
      title="CMS settings"
      description="Defaults for content, media, SEO and publishing. They apply to new content and to checks, never to what is already published."
    >
      <UnsavedWarning dirty={formState.isDirty} pending={send.isPending} committed={committed} />
      <FormProvider {...form}>
        <form
          className="cu"
          noValidate
          onSubmit={handleSubmit((data) =>
            send.mutate(
              { action: 'settings', data },
              {
                onSuccess: () => {
                  committed.current = true;
                  reset(data);
                },
              },
            ),
          )}
        >
          <Panel title="General">
            <div className="cu-fields">
              <Sel
                name="language"
                label="Default content language"
                options={['English', 'Hindi']}
              />
              <Sel name="timeZone" label="Default publishing time zone" options={timeZones} />
              <Sel
                name="template"
                label="Default page template"
                options={['Standard', 'Narrow', 'Full width']}
              />
              <Sel
                name="defaultStatus"
                label="Default status of new content"
                options={['Draft', 'Pending Review']}
              />
            </div>
            <Check name="requireReview" label="Require review before publishing" />
          </Panel>
          <Panel title="Homepage">
            <div className="cu-fields">
              <Num name="maxSections" label="Most homepage sections" />
              <Sel name="container" label="Default container width" options={containers} />
              <Sel name="spacing" label="Default section spacing" options={spacings} />
              <Num name="productColumns" label="Default product grid columns" />
              <Num name="categoryColumns" label="Default category grid columns" />
            </div>
          </Panel>
          <Panel title="Banners">
            <div className="cu-fields">
              <Text name="recommended.hero" label="Recommended hero size" />
              <Text name="recommended.promo" label="Recommended promotional size" />
              <Text name="recommended.announcement" label="Recommended announcement size" />
              <Text name="recommended.category" label="Recommended category banner size" />
              <Sel name="aspect" label="Default aspect ratio" options={aspects} />
              <Num name="maxImageMb" label="Largest image (MB)" step="any" />
              <Num name="overlayOpacity" label="Default overlay opacity (%)" />
            </div>
            <Check name="requireAlt" label="Require alternative text before publishing images" />
          </Panel>
          <Panel title="Hero sliders">
            <div className="cu-fields">
              <Num name="interval" label="Default slide interval (seconds)" />
              <Sel name="transition" label="Default transition" options={['Slide', 'Fade']} />
            </div>
            <div className="cu-line">
              <Check name="autoplay" label="Autoplay by default" />
              <Check name="dots" label="Show pagination indicators by default" />
            </div>
          </Panel>
          <Panel title="Media">
            <Controller
              control={control}
              name="allowedTypes"
              render={({ field }) => (
                <Checks
                  title="Allowed file types"
                  options={[
                    'image/jpeg',
                    'image/png',
                    'image/webp',
                    'video/mp4',
                    'application/pdf',
                  ]}
                  value={field.value}
                  set={field.onChange}
                />
              )}
            />
            <div className="cu-fields">
              <Num name="maxVideoMb" label="Largest video (MB)" step="any" />
              <Num name="maxAttachments" label="Most files per upload" />
              <Num name="storageWarningMb" label="Storage warning (MB)" step="any" />
            </div>
            <p>Verification documents of sellers never belong in this library.</p>
          </Panel>
          <Panel title="SEO">
            <div className="cu-fields">
              <Text name="titlePattern" label="Meta title pattern" note="Include {title}." />
              <Text name="defaultDescription" label="Default meta description" />
            </div>
            <MediaField name="defaultOgImage" label="Default social sharing image" />
            <Check name="defaultIndex" label="Allow indexing by default" />
          </Panel>
          <Panel title="Publishing and navigation">
            <div className="cu-fields">
              <Num
                name="versionRetention"
                label="Versions kept per record"
                note="Published and scheduled versions are always kept."
              />
              <Num name="menuDepth" label="Deepest menu level" />
            </div>
            <div className="cu-line">
              <Check name="schedules" label="Enable publishing schedules" />
              <Check name="validateBeforePublish" label="Run content checks before publishing" />
            </div>
            <Controller
              control={control}
              name="approvedDomains"
              render={({ field }) => (
                <label>
                  Approved external domains (separated by commas)
                  <input
                    value={field.value.join(', ')}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value
                          .split(',')
                          .map((x) => x.trim())
                          .filter(Boolean),
                      )
                    }
                  />
                  <small>
                    Empty allows any https address. Links to other domains are marked unavailable.
                  </small>
                </label>
              )}
            />
            <Num name="latency" label="Simulated network delay (ms)" />
          </Panel>
          {Object.keys(formState.errors).length > 0 && (
            <p role="alert">Fix the highlighted fields to save.</p>
          )}
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <Button type="submit" disabled={send.isPending || !formState.isDirty}>
              Save settings
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!formState.isDirty}
              onClick={() => reset(settings)}
            >
              Discard changes
            </Button>
          </div>
        </form>
      </FormProvider>
    </Page>
  );
}
export default function CmsSettings() {
  const q = useCmsConfig();
  if (!q.data) return <Wait query={q} />;
  return <Form key={JSON.stringify(q.data.settings)} settings={q.data.settings} />;
}
