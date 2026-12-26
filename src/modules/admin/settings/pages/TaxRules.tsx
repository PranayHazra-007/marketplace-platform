import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useCan } from '@/shared/access-control/hooks/store';
import type { TaxRule } from '@/shared/configuration/store';
import { Load, Panel, send, Table } from '../ui';
import type { GroupData } from './GroupPage';

const blank = { name: '', category: '', ratePercent: 18, hsn: '', jurisdiction: 'India', exempt: false, startsAt: new Date().toISOString().slice(0, 10), endsAt: '', status: 'active' as TaxRule['status'] };

export default function TaxRules({ group }: { group: GroupData }) {
  const allowed = useCan('settings.tax.update');
  const client = useQueryClient();
  const [edit, setEdit] = useState<Omit<TaxRule, 'id'> & { id?: string }>(blank);
  const [amount, setAmount] = useState(1000);
  const [interState, setInterState] = useState(false);
  const [ruleId, setRuleId] = useState('');
  const save = useMutation({
    mutationFn: (rule: Omit<TaxRule, 'id'> & { id?: string }) => send(rule.id ? 'settings/tax/rules/' + rule.id : 'settings/tax/rules', rule.id ? 'PATCH' : 'POST', rule),
    onSuccess: async () => {
      toast.success('Tax configuration saved');
      setEdit(blank);
      await client.invalidateQueries({ queryKey: ['system'] });
    },
    onError: (e) => toast.error(e.message),
  });
  const makeDefault = useMutation({
    mutationFn: (r: TaxRule) => send('settings/tax', 'PATCH', { values: { taxBasisPoints: Math.round(r.ratePercent * 100) }, version: group.version, reason: 'Default tax category: ' + r.name }),
    onSuccess: async () => {
      toast.success('Default rate updated for new orders');
      await client.invalidateQueries({ queryKey: ['system'] });
    },
    onError: (e) => toast.error(e.message),
  });
  const text = (key: 'name' | 'category' | 'hsn' | 'jurisdiction' | 'startsAt' | 'endsAt', label: string, type = 'text') => (
    <label className="sys-field">{label}<input type={type} value={edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} /></label>
  );

  return (
    <Load<TaxRule[]> path="settings/tax/rules">
      {(rules) => {
        const rule = rules.find((r) => r.id === ruleId) ?? rules.find((r) => r.status === 'active');
        const rate = group.values.enabled ? (rule?.ratePercent ?? 0) : 0;
        const inclusive = Boolean(group.values.taxInclusive);
        const tax = Math.round((amount * 100 * rate) / (inclusive ? 100 + rate : 100)) / 100;
        const half = Math.round(tax * 50) / 100;
        return (
          <>
            <Panel title="Tax configurations">
              <p className="muted">Orders use the default rate above. “Use as default” copies a configuration's rate there.</p>
              <Table
                columns={['Name', 'Category', 'Rate', 'HSN/SAC', 'Jurisdiction', 'Effective', 'Status', 'Actions']}
                rows={rules.map((r) => ({
                  id: r.id,
                  cells: [r.name, r.category, r.exempt ? 'Exempt' : r.ratePercent + '%', r.hsn || '—', r.jurisdiction, `${r.startsAt} – ${r.endsAt || 'open'}`, r.status,
                    <span className="sys-actions">
                      <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => setEdit(r)}>Edit</Button>
                      <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => save.mutate({ ...r, status: r.status === 'active' ? 'disabled' : 'active' })}>{r.status === 'active' ? 'Disable' : 'Enable'}</Button>
                      <Button size="sm" variant="ghost" disabled={!allowed || r.status === 'archived'} onClick={() => save.mutate({ ...r, status: 'archived' })}>Archive</Button>
                      <Button size="sm" variant="ghost" disabled={!allowed || r.status !== 'active'} onClick={() => makeDefault.mutate(r)}>Use as default</Button>
                    </span>],
                }))}
              />
            </Panel>
            <Panel title={edit.id ? 'Edit tax configuration' : 'New tax configuration'}>
              <form onSubmit={(e) => { e.preventDefault(); save.mutate(edit); }}>
                <div className="sys-grid">
                  {text('name', 'Name')}{text('category', 'Tax category')}
                  <label className="sys-field">GST rate (%)<input type="number" min={0} max={100} step="0.01" value={edit.ratePercent} onChange={(e) => setEdit({ ...edit, ratePercent: Number(e.target.value) })} /></label>
                  {text('hsn', 'HSN or SAC reference')}{text('jurisdiction', 'Jurisdiction')}{text('startsAt', 'Effective from', 'date')}{text('endsAt', 'Effective until', 'date')}
                  <label className="sys-field">Exempt<input type="checkbox" checked={edit.exempt} onChange={(e) => setEdit({ ...edit, exempt: e.target.checked, ratePercent: e.target.checked ? 0 : edit.ratePercent })} /></label>
                </div>
                <div className="sys-actions">
                  <Button type="submit" size="sm" disabled={!allowed || save.isPending}>{edit.id ? 'Save configuration' : 'Create configuration'}</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEdit(blank)}>Clear</Button>
                </div>
              </form>
            </Panel>
            <Panel title="Mock tax calculation">
              <div className="sys-actions">
                <label>Amount (₹) <input type="number" min={0} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))} /></label>
                <label>Configuration <select value={rule?.id ?? ''} onChange={(e) => setRuleId(e.target.value)}>{rules.filter((r) => r.status === 'active').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                <label><input type="checkbox" checked={interState} onChange={(e) => setInterState(e.target.checked)} /> Inter-state supply</label>
              </div>
              <p>
                Tax ₹{tax.toFixed(2)} ({inclusive ? 'included in' : 'added to'} ₹{amount.toFixed(2)}).{' '}
                {interState ? `IGST ₹${tax.toFixed(2)}.` : `CGST ₹${half.toFixed(2)}, SGST ₹${(tax - half).toFixed(2)}.`}
              </p>
            </Panel>
          </>
        );
      }}
    </Load>
  );
}
