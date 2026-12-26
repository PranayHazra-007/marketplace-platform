import { useState } from 'react';
import { Page, Panel } from '../../customers/shared/UI';
import { DeviceBar } from '../shared/components/Preview';
import { Go } from '../shared/components/Go';
import type { Device } from '../shared/types/domain';
import { HomepagePreviewFrame } from './HomepagePreviewFrame';

export default function HomepagePreview() {
  const [device, setDevice] = useState<Device>('Desktop');
  const [mode, setMode] = useState<'draft' | 'published'>('published');
  const [local, setLocal] = useState('');
  const at = local
    ? new Date(local).toISOString()
    : new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  return (
    <Page
      title="Homepage preview"
      description="Switch between the draft and the published homepage, and test scheduled content at any date."
      actions={<Go to="homepage">Back to the builder</Go>}
    >
      <Panel>
        <div className="cu-line">
          <DeviceBar device={device} set={setDevice} />
          <label>
            Show
            <select value={mode} onChange={(e) => setMode(e.target.value as 'draft' | 'published')}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <label>
            Preview date and time
            <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} />
          </label>
        </div>
      </Panel>
      <HomepagePreviewFrame mode={mode} at={at} device={device} shell />
    </Page>
  );
}
