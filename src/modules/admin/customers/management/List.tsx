import { actionsFor, customerFilters, type Review } from './actions';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { Go, Table, Page, Wait, Select, Modal, Fields, Facts } from '../shared/UI';
import { useConfig, useCustomer, useSave } from '../shared/service';
import { capabilities, type Restriction, type Command } from '../shared/domain';
import type { Config } from '../shared/contracts';
export function Bulk({
  ids,
  clear,
  config,
  initial = 'Assign',
}: {
  ids: string[];
  clear: () => void;
  config: Config;
  initial?: 'Assign' | 'Remove';
}) {
  const [op, set] = useState<Extract<Command, { action: 'bulk' }>['operation']>(initial),
    [value, change] = useState(''),
    save = useSave();
  return (
    <>
      <Select
        title="Operation"
        value={op}
        set={(v) => {
          set(v as typeof op);
          change('');
        }}
        options={['Assign', 'Remove', 'Tag', 'Activate', 'Deactivate']}
        empty=""
      />
      {op === 'Tag' ? (
        <label>
          Tags
          <input value={value} onChange={(e) => change(e.target.value)} />
        </label>
      ) : (
        ['Assign', 'Remove'].includes(op) && (
          <Select
            title="Group"
            options={config.groups.filter((g) => g.active || op === 'Remove')}
            value={value}
            set={change}
            empty="Choose group"
          />
        )
      )}
      <Button permission="customers.update"
        disabled={save.isPending}
        onClick={() => {
          if (confirm(op + ' for ' + ids.length + ' customer(s)?'))
            save.mutate({ action: 'bulk', ids, value, operation: op }, { onSuccess: clear });
        }}
      >
        Apply
      </Button>
    </>
  );
}
export function ReviewDialog({
  review,
  close,
  config,
}: {
  review: Review;
  close: () => void;
  config: Config;
}) {
  const { id, target } = review,
    q = useCustomer(id),
    save = useSave();
  const [data, set] = useState<Restriction>({
    status: target === 'Assign' ? 'Active' : target,
    reason: '',
    notes: '',
    effective: todayKey(),
    review: '',
    capabilities: ['New orders', 'Mock login'],
  });
  return (
    <Modal
      title={target === 'Assign' ? 'Manage groups' : 'Change account to ' + target}
      close={close}
    >
      {q.data ? (
        <>
          <Facts
            data={{
              customer: q.data.person.name,
              code: q.data.person.code,
              status: q.data.person.status,
              reason: q.data.restriction?.reason ?? '—',
              restrictions: q.data.restriction?.capabilities.join(', ') ?? '—',
              wallet: q.data.wallet.status,
            }}
          />
          {target === 'Assign' ? (
            <Bulk ids={[id]} clear={close} config={config} />
          ) : (
            <>
              <Fields data={data} set={set} keys={['reason', 'effective', 'review', 'notes']} />
              {['Suspended', 'Blocked'].includes(target) && (
                <>
                  <h2>Affected capabilities</h2>
                  {capabilities.map((k) => (
                    <label className="cu-check" key={k}>
                      <input
                        type="checkbox"
                        checked={data.capabilities.includes(k)}
                        onChange={(e) =>
                          set({
                            ...data,
                            capabilities: e.target.checked
                              ? [...data.capabilities, k]
                              : data.capabilities.filter((x) => x !== k),
                          })
                        }
                      />
                      {k}
                    </label>
                  ))}
                </>
              )}
              <p>
                Existing purchases and balances are preserved. Closed accounts cannot be reopened.
              </p>
              <Button permission="customers.update"
                disabled={!data.reason.trim() || save.isPending}
                onClick={() => {
                  if (confirm('Confirm account change to ' + target + '?'))
                    save.mutate({ action: 'status', id, data }, { onSuccess: close });
                }}
              >
                Confirm change
              </Button>
            </>
          )}
        </>
      ) : (
        <Wait query={q} />
      )}
    </Modal>
  );
}
export default function List() {
  const config = useConfig(),
    [review, set] = useState<Review>();
  if (!config.data) return <Wait query={config} />;
  const c = config.data;
  return (
    <Page
      title="All customers"
      description="Manage accounts, contact preferences and memberships. Date filters use registration dates."
      actions={<Go to="list/create">Add customer</Go>}
    >
      <Table
        resource="customers"
        columns
        filters={{ ...customerFilters(c), min: 'number', max: 'number', orders: 'number' }}
        to={(r) => 'list/' + r.id}
        actions={(r) => actionsFor(r, set)}
        bulk={(ids, clear) => <Bulk ids={ids} clear={clear} config={c} />}
      />
      {review && <ReviewDialog config={c} review={review} close={() => set(undefined)} />}
    </Page>
  );
}
