import { Wait } from '../../customers/shared/UI';
import { Frame } from '../shared/components/Preview';
import { FooterView, Header } from '../shared/renderers/parts';
import { HomepageView } from '../shared/renderers/registry';
import {
  usePreviewHomepage,
  usePreviewSections,
  usePreviewShell,
} from '../shared/services/cms-service';
import type { Device, Section } from '../shared/types/domain';
import type { RHomepage } from '../shared/types/storefront';

function Body({
  home,
  mode,
  at,
  device,
  shell,
}: {
  home: RHomepage;
  mode: 'draft' | 'published';
  at: string;
  device: Device;
  shell: boolean;
}) {
  const s = usePreviewShell(mode, at, device);
  return (
    <>
      {shell && s.data && <Header menus={s.data.menus} announcements={s.data.announcements} />}
      <HomepageView sections={home.sections} />
      {shell && s.data?.footer && <FooterView footer={s.data.footer} />}
    </>
  );
}
function Local({
  sections,
  at,
  device,
  shell,
}: {
  sections: Section[];
  at: string;
  device: Device;
  shell: boolean;
}) {
  const q = usePreviewSections(sections, at, device);
  if (!q.data) return <Wait query={q} />;
  return (
    <Frame device={device} label="Administrative preview of the unsaved draft">
      <Body home={q.data} mode="draft" at={at} device={device} shell={shell} />
    </Frame>
  );
}
function Remote({
  mode,
  at,
  device,
  shell,
}: {
  mode: 'draft' | 'published';
  at: string;
  device: Device;
  shell: boolean;
}) {
  const q = usePreviewHomepage(mode, at, device);
  if (!q.data) return <Wait query={q} />;
  return (
    <Frame
      device={device}
      label={
        'Administrative preview of the ' +
        mode +
        ' homepage' +
        (mode === 'published' && q.data.version ? ' (version ' + q.data.version + ')' : '')
      }
    >
      <Body home={q.data} mode={mode} at={at} device={device} shell={shell} />
    </Frame>
  );
}
/** The homepage as the storefront would resolve it. Unsaved sections can be passed in to see them before saving. */
export function HomepagePreviewFrame(p: {
  sections?: Section[];
  mode: 'draft' | 'published';
  at: string;
  device: Device;
  shell: boolean;
}) {
  return p.sections && p.mode === 'draft' ? (
    <Local sections={p.sections} at={p.at} device={p.device} shell={p.shell} />
  ) : (
    <Remote mode={p.mode} at={p.at} device={p.device} shell={p.shell} />
  );
}
