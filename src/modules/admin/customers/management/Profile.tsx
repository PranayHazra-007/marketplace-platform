import { customerSnapshot } from '../shared/checkout';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useConfig, useCustomer, useSave } from '../shared/service';
import {
  Page,
  Panel,
  Photo,
  Metrics,
  Menu,
  Go,
  Table,
  Facts,
  Wait,
  Select,
  Modal,
} from '../shared/UI';
import { ReturnsPanel } from '../../returns-refunds/shared/ReturnsPanel';
import { ReviewsPanel } from '../../reviews/shared/ReviewsPanel';
import { Go as PaymentGo } from '../../payments/shared/UI';
import { money, type Note, type Customer } from '../shared/domain';
import { ReviewDialog } from './List';
const tabs = [
  'Overview',
  'Personal information',
  'Addresses',
  'Groups & segments',
  'Purchase history',
  'Wallet & rewards',
  'Preferences',
  'Account restrictions',
  'Activity timeline',
];
export default function Profile() {
  const { id } = useParams();
  return <RecordView key={id} id={id!} />;
}
function RecordView({ id }: { id: string }) {
  const q = useCustomer(id),
    cfg = useConfig(),
    [tab, select] = useState(0),
    [review, set] = useState<{ id: string; target: Customer['status'] | 'Assign' }>(),
    [note, edit] = useState<Partial<Note>>(),
    [filter, change] = useState(''),
    save = useSave();
  if (!q.data) return <Wait query={q} />;
  if (!cfg.data) return <Wait query={cfg} />;
  const { person: p, restriction: r, notes, addresses } = q.data,
    c = cfg.data,
    fixed = { customerId: id },
    groups = c.groups
      .filter((g) => p.groups.includes(g.id))
      .map((g) => g.name)
      .join(', '),
    tier = c.tiers.find((t) => t.id === p.tier)?.name || '—';
  const snapshot = customerSnapshot(q.data, c.settings, c.groups);
  const row = { id, image: p.image, status: p.status, values: { Customer: p.name } };
  return (
    <Page
      title={p.name}
      description={p.code}
      actions={
        <>
          <Go to="list">All customers</Go>
          <Menu actions={{ ...actionsFor(row, set), 'Add internal note': () => edit({}) }} />
        </>
      }
    >
      <Panel>
        <div className="cu-line">
          <Photo row={row} large />
          <StatusBadge status={p.status} />
          <strong>{tier}</strong>
          <span>{groups}</span>
        </div>
        <Facts
          data={{
            email: p.email,
            phone: p.phone,
            emailVerification: p.emailCheck,
            phoneVerification: p.phoneCheck,
            registered: p.registered,
          }}
        />
      </Panel>
      <Metrics
        data={{
          orders: p.orders,
          completed: p.completed,
          spending: money(p.spending),
          averageOrder: money(p.average),
          cancelled: p.cancelled,
          returned: p.returned,
          wallet: money(p.balance),
          points: p.points,
        }}
      />
      <div className="cu-line">
        {tabs.map((t, i) => (
          <Button
            key={t}
            size="sm"
            variant={tab === i ? 'default' : 'outline'}
            onClick={() => select(i)}
          >
            {t}
          </Button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <Panel title="Account overview">
            <Facts
              data={{
                type: p.type,
                orderEligible: snapshot.orderEligible,
                mockLoginEligible: snapshot.loginEligible,
                engagement: p.engagement,
                lastPurchase: p.lastPurchase,
                lastActivity: p.lastActivity,
                lastLogin: p.lastLogin || 'Unavailable',
                tags: p.tags,
                createdBy: p.createdBy,
                updated: p.updatedAt,
              }}
            />
          </Panel>
          <Panel title="Internal notes · administrators only">
            <div className="cu-line">
              <Select
                title="Category"
                options={[...new Set(notes.map((n) => n.category))]}
                value={filter}
                set={change}
              />
              <Button permission="customers.update" onClick={() => edit({})}>Add internal note</Button>
            </div>
            {notes
              .filter((n) => !filter || filter === n.category)
              .map((n) => (
                <div key={n.id}>
                  <div className="cu-line">
                    <span>
                      {n.category} · {n.by} · {n.updatedAt}
                    </span>
                    <Menu actions={{ Edit: () => edit(n) }} />
                  </div>
                  <p>{n.content}</p>
                </div>
              ))}
            {!notes.length && <p>No internal notes.</p>}
          </Panel>
        </>
      )}
      {tab === 1 && (
        <Panel>
          <Facts
            data={{
              firstName: p.firstName,
              lastName: p.lastName,
              dateOfBirth: p.birth,
              gender: p.gender,
              language: p.language,
              source: p.source,
              created: p.createdAt,
            }}
          />
        </Panel>
      )}
      {tab === 2 && (
        <Panel>
          <Go to={'addresses?customerId=' + id}>Manage addresses ({addresses.length})</Go>
          {addresses.map((a) => (
            <Go key={a.id} to={'addresses/' + a.id}>
              {a.label} · {a.city} {a.defaultShipping ? '· Shipping' : ''}{' '}
              {a.defaultBilling ? '· Billing' : ''}
            </Go>
          ))}
        </Panel>
      )}
      {tab === 3 && (
        <Panel>
          <Facts
            data={{
              groups,
              segments: c.segments
                .filter((x) => p.segments.includes(x.id))
                .map((x) => x.name)
                .join(', '),
              tier,
            }}
          />
          {p.status !== 'Closed' && (
            <Button permission="customers.update" onClick={() => set({ id, target: 'Assign' })}>Manage groups</Button>
          )}
        </Panel>
      )}
      {tab === 4 && (
        <>
          <Go to={'purchase-history/' + id}>Purchase history</Go>
          <PaymentGo to={'transactions?customerId=' + id}>Payment history</PaymentGo>
          <PaymentGo to={'/admin/shipping/shipments?customerId=' + id}>Shipments</PaymentGo>
          <PaymentGo to={'/admin/returns-refunds/requests/create?customer=' + p.code}>
            Create mock return
          </PaymentGo>
          <Table fixed={fixed} resource="customers/purchase-history" />
          <ReturnsPanel filter={{ customerId: id }} />
          <ReviewsPanel filter={{ customerId: id }} title="Reviews written by this customer" />
        </>
      )}
      {tab === 5 && (
        <>
          <Go to={'wallet-rewards/' + id}>Manage wallet and points</Go>
          <Table resource="transactions" fixed={fixed} />
          <Table resource="rewards" fixed={fixed} />
        </>
      )}
      {tab === 6 && (
        <Panel>
          <Facts
            data={{
              communication: p.channel,
              payment: p.payment,
              emailAlerts: p.emailAlerts,
              sms: p.sms,
              promotionalConsent: p.consent,
              marketing: p.marketing,
            }}
          />
        </Panel>
      )}
      {tab === 7 && (
        <Panel>
          <Facts
            data={{
              reason: r?.reason ?? 'None',
              effective: r?.effective ?? '',
              review: r?.review ?? '',
              notes: r?.notes ?? '',
              restricted: r?.capabilities.join(', ') ?? '',
              closed: p.closedAt,
            }}
          />
        </Panel>
      )}
      {tab === 8 && <Table resource="customer-activity" fixed={fixed} />}
      {review && <ReviewDialog review={review} config={c} close={() => set(undefined)} />}
      {note && (
        <Modal title="Internal note" close={() => edit(undefined)}>
          <p>Keep sensitive information out of notes.</p>
          <label>
            Category
            <input
              value={note.category ?? ''}
              onChange={(e) => edit({ ...note, category: e.target.value })}
            />
          </label>
          <label>
            Content
            <textarea
              value={note.content ?? ''}
              onChange={(e) => edit({ ...note, content: e.target.value })}
            />
          </label>
          <Button permission="customers.update"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                {
                  action: 'note',
                  id,
                  noteId: note.id ?? '',
                  category: note.category ?? '',
                  content: note.content ?? '',
                },
                { onSuccess: () => edit(undefined) },
              )
            }
          >
            Save note
          </Button>
        </Modal>
      )}
    </Page>
  );
}

import { actionsFor } from './actions';
