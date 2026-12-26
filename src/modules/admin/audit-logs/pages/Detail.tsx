import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { canOpen, useAccessStore } from '@/shared/access-control/hooks/store';
import type { AuditEvent } from '@/shared/audit/log';
import { Diff, Load, Panel, Table, when } from '@/modules/admin/settings/ui';

const pages: Record<string, string> = {
  products: '/admin/products/', brands: '/admin/brands/', categories: '/admin/categories/', orders: '/admin/orders/list/',
  sellers: '/admin/sellers/list/', customers: '/admin/customers/list/', 'commission-rules': '/admin/sellers/commissions/',
};

export default function Detail() {
  const { eventId = '' } = useParams();
  const me = useAccessStore((s) => s.me);
  return (
    <>
      <PageHeader title="Audit event" description="Audit events are read-only.">
        <Link to="/admin/audit-logs/activities">Back to all activity</Link>
      </PageHeader>
      <Load<{ event: AuditEvent; related: AuditEvent[] }> path={'audit/events/' + encodeURIComponent(eventId)}>
        {({ event: e, related }) => {
          const path = pages[e.target.type] && e.target.id ? pages[e.target.type] + e.target.id : '';
          const facts: [string, string][] = [
            ['Event ID', e.id], ['Event', e.type], ['Category', e.category], ['Severity', e.severity], ['Module', e.module], ['Action', e.action],
            ['Outcome', e.outcome], ['Timestamp', when(e.at)], ['Administrator', e.actor.name], ['Administrator ID', e.actor.id || '—'],
            ['Role at the time', e.actor.role || '—'], ['Target', [e.target.type, e.target.name].filter(Boolean).join(': ') || '—'],
            ['Description', e.description], ['Reason', e.reason || '—'], ['Correlation ID', e.correlationId], ['Source', e.source],
          ];
          return (
            <>
              <Panel title="Details">
                <dl className="sys-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                {path && canOpen(me, path) && <Link to={path}>Open related record</Link>}
              </Panel>
              <Panel title="Field changes"><Diff changes={e.changes} /></Panel>
              <Panel title="Related events">
                <Table columns={['When', 'Event', 'Outcome']} rows={related.map((r) => ({ id: r.id, cells: [when(r.at), <Link to={'/admin/audit-logs/activities/' + r.id}>{r.type}</Link>, r.outcome] }))} />
              </Panel>
            </>
          );
        }}
      </Load>
    </>
  );
}
