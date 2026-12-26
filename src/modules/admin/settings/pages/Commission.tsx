import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import type { AuditEvent } from '@/shared/audit/log';
import { commissionFor } from '@/modules/admin/sellers/shared/services/commission';
import type { CommissionRule } from '@/modules/admin/sellers/shared/types';
import { Confirm, Load, Panel, send, Table, when } from '../ui';

const rupees = (minor: number | null) => (minor == null ? '—' : '₹' + (minor / 100).toLocaleString('en-IN'));
const terms = (r: CommissionRule) =>
  [r.type !== 'fixed-per-unit' && `${r.ratePercent}%`, r.type !== 'percentage' && `${rupees(r.fixedMinor)} per unit`].filter(Boolean).join(' + ');
const scope = (r: CommissionRule) => [r.sellerId ?? 'All sellers', r.categoryId ?? 'All categories', r.tier].filter(Boolean).join(' · ');

export default function Commission() {
  // The rules belong to Seller Management, so both permissions are needed to change one.
  const settingsAllowed = useCan('settings.commission.update');
  const sellersAllowed = useCan('sellers.manage');
  const allowed = settingsAllowed && sellersAllowed;
  const client = useQueryClient();
  const [amount, setAmount] = useState(1000);
  const [quantity, setQuantity] = useState(1);
  const [compare, setCompare] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: ({ rule, create }: { rule: Partial<CommissionRule>; create?: boolean }) =>
      send(create ? 'commission-rules' : 'commission-rules/' + rule.id, create ? 'POST' : 'PATCH', rule),
    onSuccess: async () => {
      toast.success('Commission rule saved');
      await client.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="Commission Settings" description="Precedence: seller and category, then seller, category, tier, and the global default. Priority breaks ties.">
        <Button size="sm" variant="outline" asChild><Link to="/admin/sellers/commissions">Seller commissions</Link></Button>
        {allowed && <Button size="sm" asChild><Link to="/admin/sellers/commissions/create">Create rule</Link></Button>}
      </PageHeader>
      <p className="sys-note">A rule change affects new orders only. Each order line keeps the rule and amount it was created with.</p>
      <Load<CommissionRule[]> path="commission-rules">
        {(rules) => (
          <>
            <Panel title="Rules">
              <Table
                columns={['Compare', 'Rule', 'Terms', 'Scope', 'Min / Max', 'Effective', 'Priority', 'Version', 'Status', 'Actions']}
                rows={rules.map((r) => ({
                  id: r.id,
                  cells: [
                    <input type="checkbox" aria-label={'Compare ' + r.name} checked={compare.includes(r.id)} onChange={(e) => setCompare(e.target.checked ? [...compare, r.id] : compare.filter((x) => x !== r.id))} />,
                    <><strong>{r.name}</strong><br /><small className="muted">{r.description || r.code}</small></>,
                    terms(r), scope(r), `${rupees(r.minMinor)} / ${rupees(r.maxMinor)}`, `${r.startsAt} – ${r.endsAt ?? 'open'}`, r.priority, r.version ?? 1,
                    r.archived ? 'Archived' : r.active ? 'Active' : 'Disabled',
                    <span className="sys-actions">
                      {allowed && <Button size="sm" variant="ghost" asChild><Link to={`/admin/sellers/commissions/${r.id}/edit`}>Edit</Link></Button>}
                      <Button size="sm" variant="ghost" disabled={!allowed || r.archived} onClick={() => save.mutate({ rule: { ...r, active: !r.active } })}>{r.active ? 'Disable' : 'Enable'}</Button>
                      <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => save.mutate({ create: true, rule: { ...r, id: undefined, version: undefined, createdAt: undefined, active: false, archived: false, name: r.name + ' (copy)', code: r.code + '-' + Date.now().toString(36).toUpperCase() } })}>Duplicate</Button>
                      <Confirm label="Archive" message={`“${r.name}” stops applying to new orders. Past orders are unchanged.`} disabled={!allowed || r.archived} onConfirm={() => save.mutate({ rule: { ...r, archived: true } })} />
                    </span>,
                  ],
                }))}
              />
            </Panel>
            <Panel title="Calculation preview and comparison">
              <div className="sys-actions">
                <label>Line value (₹) <input type="number" min={0} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))} /></label>
                <label>Quantity <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value))))} /></label>
              </div>
              <Table
                empty="Tick rules above to compare them."
                columns={['Rule', 'Terms', 'Commission', 'Seller receives']}
                rows={rules.filter((r) => compare.includes(r.id)).map((r) => {
                  const c = commissionFor(r, amount * 100, quantity);
                  return { id: r.id, cells: [r.name, terms(r), rupees(c), rupees(amount * 100 - c)] };
                })}
              />
            </Panel>
          </>
        )}
      </Load>
      <Load<{ items: AuditEvent[] }> path="audit/events?search=&pageSize=50&category=financial">
        {({ items }) => (
          <Panel title="Configuration history">
            <Table
              columns={['When', 'By', 'Rule', 'Outcome', 'Event']}
              rows={items.filter((e) => e.target.type === 'commission-rules').map((e) => ({ id: e.id, cells: [when(e.at), e.actor.name, e.target.name, e.outcome, <Link to={'/admin/audit-logs/activities/' + e.id}>View changes</Link>] }))}
            />
          </Panel>
        )}
      </Load>
    </>
  );
}
