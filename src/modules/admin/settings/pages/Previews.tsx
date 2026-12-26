import type { GroupId, Values } from '@/shared/configuration/groups';
import { maintenanceActive } from '@/shared/configuration/store';
import { Panel } from '../ui';

export default function Previews({ id, values }: { id: GroupId; values: Values }) {
  const v = (k: string) => String(values[k] ?? '');
  if (id === 'general')
    return (
      <Panel title="Branding preview">
        {[['Light header', v('logo'), '#ffffff', '#111827'], ['Dark header', v('logoDark') || v('logo'), '#111827', '#f9fafb']].map(([label, logo, background, color]) => (
          <div key={label} className="sys-preview" style={{ background, color }} aria-label={label}>
            {logo ? <img src={logo} alt="" /> : <span className="sys-swatch" style={{ background: v('primaryColor') }} />}
            <strong>{v('platformName')}</strong>
            <span className="sys-chip" style={{ background: v('primaryColor') }}>Primary</span>
            <span className="sys-chip" style={{ background: v('secondaryColor') }}>Secondary</span>
          </div>
        ))}
        <p className="muted">Favicon: {v('favicon') ? <img src={v('favicon')} alt="Favicon preview" width={24} height={24} /> : 'browser default'}</p>
      </Panel>
    );
  if (id === 'maintenance')
    return (
      <Panel title="Maintenance screen preview">
        <div className="sys-maintenance">
          <h3>{v('title')}</h3>
          <p>{v('message')}</p>
          {v('endsAt') && <p>Expected back: {new Date(v('endsAt')).toLocaleString('en-IN')}</p>}
        </div>
        <p className="muted">With these values maintenance would be {maintenanceActive(values) ? 'active now' : 'inactive now'}.</p>
      </Panel>
    );
  return null;
}
