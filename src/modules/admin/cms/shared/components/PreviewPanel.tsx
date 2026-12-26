import { useState } from 'react';
import { Panel, Wait } from '../../../customers/shared/UI';
import { EntryView } from '../renderers/entry';
import { Empty } from '../renderers/parts';
import { usePreviewEntry } from '../services/cms-service';
import type { Device } from '../types/domain';
import { DeviceBar, Frame } from './Preview';

/** The record as the storefront would resolve it, for the draft or for the published version, at any date. */
export function PreviewPanel({
  id,
  version,
  zone = 'Asia/Kolkata',
}: {
  id: string;
  version?: number;
  zone?: string;
}) {
  const [device, setDevice] = useState<Device>('Desktop');
  const [mode, setMode] = useState<'draft' | 'published'>('draft');
  const [local, setLocal] = useState('');
  const at = local ? new Date(local + ':00' + offsetText(zone)).toISOString() : '';
  const q = usePreviewEntry<unknown>(
    id,
    mode,
    at || new Date(Math.floor(Date.now() / 60000) * 60000).toISOString(),
    device,
    version,
  );
  return (
    <Panel title={version ? 'Preview of version ' + version : 'Preview'}>
      <div className="cu-line">
        <DeviceBar device={device} set={setDevice} />
        {!version && (
          <label>
            Show
            <select value={mode} onChange={(e) => setMode(e.target.value as 'draft' | 'published')}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
        )}
        <label>
          Preview date and time
          <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} />
        </label>
      </div>
      {!q.data ? (
        <Wait query={q} />
      ) : q.data.resolved === null ? (
        <Empty text={q.data.hidden} />
      ) : (
        <Frame device={device}>
          <EntryView kind={q.data.kind} resolved={q.data.resolved} />
        </Frame>
      )}
    </Panel>
  );
}
// The browser date input has no zone. India has no daylight saving, so a fixed offset is exact there.
function offsetText(zone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    timeZoneName: 'longOffset',
  }).formatToParts(new Date());
  const v = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  return v === 'GMT' ? '+00:00' : v.replace('GMT', '');
}
