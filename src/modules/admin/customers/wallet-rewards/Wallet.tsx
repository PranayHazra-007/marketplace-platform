import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useConfig, useCustomer, useSave } from '../shared/service';
import { Page, Table, Panel, Modal, Fields, Go, Wait, Select, Metrics, Facts } from '../shared/UI';
import {
  walletTypes,
  rewardTypes,
  tierFor,
  money,
  type Tier,
  type Adjustment,
  type Entry,
} from '../shared/domain';
import type { Config, Detail } from '../shared/contracts';
export default function Wallet() {
  const { customerId } = useParams(),
    q = useCustomer(customerId),
    cfg = useConfig();
  if (!cfg.data) return <Wait query={cfg} />;
  if (customerId && !q.data) return <Wait query={q} />;
  return (
    <Page
      title="Wallet & rewards"
      description="Development simulation · Wallet amounts are in INR. Points are separate and have no cash value."
      actions={
        <>
          {customerId && <Go to="wallet-rewards">All wallets</Go>}
          <Go to="settings">Program settings</Go>
        </>
      }
    >
      {customerId && q.data ? (
        <Account key={customerId} detail={q.data} config={cfg.data} />
      ) : (
        <>
          <Table resource="customer-wallets" to={(r) => 'wallet-rewards/' + r.id} />
          <Panel title="Recent wallet transactions">
            <Table
              resource="transactions"
              stats={false}
              actions={(r) => ({ 'Open wallet': 'wallet-rewards/' + r.customerId })}
            />
          </Panel>
          <Tiers config={cfg.data} />
        </>
      )}
    </Page>
  );
}
function Tiers({ config: c }: { config: Config }) {
  const [tier, set] = useState<Tier>(),
    [sample, change] = useState({ points: 0, spending: 0 }),
    save = useSave();
  return (
    <Panel title="Loyalty tiers">
      <p>The highest ordered active tier meeting both minimums wins. Spending uses INR.</p>
      <div className="cu-fields">
        {c.tiers.map((t) => (
          <div key={t.id}>
            <Button permission="customers.update" variant="outline" onClick={() => set(t)}>
              {t.name} · {t.active ? 'Edit' : 'Inactive'}
            </Button>
            <p>
              {t.points} pts · {money(t.spending)} · ×{t.multiplier}
            </p>
          </div>
        ))}
      </div>
      <Button permission="customers.manage"
        onClick={() =>
          set({
            id: '',
            name: '',
            points: 0,
            spending: 0,
            multiplier: 1,
            order: c.tiers.length,
            active: true,
            benefits: '',
          })
        }
      >
        Add tier
      </Button>
      <h2>Preview tier</h2>
      <Fields data={sample} set={change} keys={['points', 'spending']} />
      <strong>
        {
          c.tiers.find(
            (t) =>
              t.id === tierFor(c.tiers, sample.points, sample.spending, c.settings.defaultTier),
          )?.name
        }
      </strong>
      {tier && (
        <Modal title="Configure tier" close={() => set(undefined)}>
          <Fields
            data={tier}
            set={set}
            keys={['name', 'points', 'spending', 'multiplier', 'benefits', 'order', 'active']}
          />
          <Button permission="customers.manage"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({ action: 'tier', data: tier }, { onSuccess: () => set(undefined) })
            }
          >
            Save tier
          </Button>
        </Modal>
      )}
    </Panel>
  );
}
function Account({ detail: d, config: c }: { detail: Detail; config: Config }) {
  const p = d.person,
    save = useSave(),
    [entry, set] = useState<Adjustment>(),
    [freeze, toggle] = useState(false),
    [reason, write] = useState('');
  function start(ledger: Adjustment['ledger'], original?: Entry) {
    set({
      ledger,
      type: original
        ? 'Corrective reversal'
        : ledger === 'Wallet'
          ? 'Manual credit adjustment'
          : 'Manual credit',
      amount: original ? Math.abs(original.amount) / (ledger === 'Wallet' ? 100 : 1) : 0,
      reason: '',
      reference: original ? 'REV-' + original.id : '',
      reverse: original?.id,
      notes: '',
      expires: '',
    });
  }
  const tier = c.tiers.find((t) => t.id === p.tier);
  const fixed = { customerId: p.id };
  return (
    <>
      <Panel title={p.name + ' · ' + p.code}>
        <Facts
          data={{ ...d.wallet, tier: tier?.name ?? '', eligibleSpending: money(p.spending) }}
        />
        <div className="cu-line">
          <Go to={'list/' + p.id}>Customer profile</Go>
          <Button permission="customers.manage" onClick={() => start('Wallet')}>Adjust wallet</Button>
          <Button permission="customers.manage" variant="outline" onClick={() => start('Rewards')}>
            Adjust points
          </Button>
          <Button permission="customers.suspend" variant="outline" onClick={() => toggle(true)}>
            {p.frozen ? 'Unfreeze' : 'Freeze'} wallet
          </Button>
        </div>
      </Panel>
      <Metrics
        data={{
          balance: money(p.balance),
          points: p.points,
          expiringWithin30Days: d.expiring.reduce((n, e) => n + e.amount, 0),
        }}
      />
      {d.expiring.map((x, i) => (
        <p key={i}>
          {x.amount} points · expiry {x.expires}
        </p>
      ))}
      {(['Wallet', 'Rewards'] as const).map((ledger) => (
        <Panel key={ledger} title={ledger + ' history'}>
          <Table
            resource={ledger === 'Wallet' ? 'transactions' : 'rewards'}
            fixed={fixed}
            filters={{ from: 'date', to: 'date' }}
            actions={(r) => {
              const e = d.entries.find((x) => x.id === r.id);
              return {
                Reverse:
                  e &&
                  !e.reverse &&
                  !d.entries.some((x) => x.reverse === r.id) &&
                  (() => start(ledger, e)),
              };
            }}
          />
        </Panel>
      ))}
      {freeze && (
        <Modal title="Wallet restriction" close={() => toggle(false)}>
          <label>
            Reason
            <input value={reason} onChange={(e) => write(e.target.value)} />
          </label>
          <Button permission="customers.suspend"
            disabled={!reason.trim() || save.isPending}
            onClick={() =>
              save.mutate(
                { action: 'freeze', id: p.id, frozen: !p.frozen, reason },
                {
                  onSuccess: () => {
                    toggle(false);
                    write('');
                  },
                },
              )
            }
          >
            Confirm {p.frozen ? 'unfreeze' : 'freeze'}
          </Button>
        </Modal>
      )}
      {entry && (
        <Modal title={entry.ledger + ' adjustment · ' + p.name} close={() => set(undefined)}>
          {entry.reverse ? (
            <Facts data={{ type: entry.type, original: entry.reverse, amount: entry.amount }} />
          ) : (
            <>
              <Select
                title="Transaction type"
                value={entry.type}
                empty=""
                options={entry.ledger === 'Wallet' ? walletTypes : rewardTypes}
                set={(type) => set({ ...entry, type })}
              />
              {entry.type === 'Mock purchase reward' ? (
                <p>
                  Use a delivered order ID. Points equal {c.settings.pointsPer100} per ₹100 ×{' '}
                  {tier?.multiplier}, rounded down.
                </p>
              ) : (
                <label>
                  {entry.ledger === 'Wallet' ? 'Amount (INR)' : 'Whole points'}
                  <input
                    type="number"
                    min="0"
                    step={entry.ledger === 'Wallet' ? '.01' : '1'}
                    value={entry.amount}
                    onChange={(e) => set({ ...entry, amount: Number(e.target.value) })}
                  />
                </label>
              )}
              <Fields
                data={entry}
                set={set}
                keys={['reference', ...(entry.ledger === 'Rewards' ? ['expires' as const] : [])]}
              />
              <p>
                Use a unique reference for each transaction. Minimum simulated redemption is{' '}
                {c.settings.minRedemption} points.
              </p>
            </>
          )}
          <Fields data={entry} set={set} keys={['reason', 'notes']} />
          <Button permission="customers.update"
            disabled={save.isPending || !entry.reason.trim() || !entry.reference.trim()}
            onClick={() => {
              const amount =
                entry.ledger === 'Wallet'
                  ? Math.round(entry.amount * 100)
                  : entry.type === 'Mock purchase reward'
                    ? 1
                    : entry.amount;
              if (entry.ledger === 'Wallet' && amount / 100 !== entry.amount)
                return alert('Use up to two decimal places.');
              if (confirm('Post ' + entry.type + ' for ' + p.code + '?'))
                save.mutate(
                  { action: 'adjust', id: p.id, data: { ...entry, amount } },
                  { onSuccess: () => set(undefined) },
                );
            }}
          >
            Confirm posting
          </Button>
        </Modal>
      )}
    </>
  );
}
