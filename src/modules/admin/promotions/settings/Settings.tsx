import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import {
  settingsSchema,
  timeZones,
  fundingSources,
  type Settings as Stored,
} from '../shared/domain';
import { usePromotionConfig, useSend } from '../shared/service';

type Key = Exclude<keyof Stored, 'maximumCombined' | 'currency'>;
const groups: { title: string; keys: Key[]; note: string }[] = [
  {
    title: 'General',
    keys: ['enabled', 'codeFormat', 'timeZone', 'funding', 'latency'],
    note: 'Latency only slows the simulated API. Include {RANDOM} once in the code format.',
  },
  {
    title: 'Coupons',
    keys: ['coupons', 'maximumCoupons', 'customerLimit', 'caseInsensitive', 'couponApproval'],
    note: 'With approval on, a new coupon waits for an administrator before it can start.',
  },
  {
    title: 'Automatic discounts and combination',
    keys: ['automatic', 'stacking', 'priority', 'conflict'],
    note: 'Best eligible discount compares every allowed combination. Priority order applies offers one by one.',
  },
  {
    title: 'Flash sales',
    keys: ['flashSales', 'flashUnits', 'scheduledFlashSales', 'quotaPolicy'],
    note: 'The quota counts promotional units. It never changes stock.',
  },
  {
    title: 'Customer offers',
    keys: ['firstOrder', 'groups', 'tiers', 'segments'],
    note: 'Turning one off stops offers of that kind from applying.',
  },
  {
    title: 'Reservations and restoration',
    keys: [
      'reservationMinutes',
      'releaseReservations',
      'restoration',
      'budgetEnforcement',
      'commission',
    ],
    note: 'Expiry is a simulated check. Restoration decides what a cancelled order gives back.',
  },
];
export default function Settings() {
  const q = usePromotionConfig();
  const [draft, set] = useState<Stored>();
  const committed = useRef(false);
  const send = useSend();
  const [shown, show] = useState(true);
  if (!q.data) return <Wait query={q} />;
  const value = draft ?? q.data.settings;
  const parsed = settingsSchema.safeParse(value);
  void shown;
  void show;
  const view = (s: Stored) => s as unknown as Record<Key, unknown>;
  return (
    <Page
      title="Promotion settings"
      description="Simulation settings kept in this browser. They apply to new evaluations, never to saved orders."
    >
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      {groups.map(({ title, keys, note }) => (
        <Panel key={title} title={title}>
          <Fields
            data={Object.fromEntries(keys.map((k) => [k, view(value)[k]])) as Record<Key, never>}
            set={(d) => set({ ...value, ...d } as Stored)}
            keys={keys}
            choices={{
              timeZone: timeZones,
              funding: fundingSources,
              conflict: ['Best eligible discount', 'Priority order'],
              quotaPolicy: [
                'Reserve when the order is created',
                'Count when the order is confirmed',
              ],
              restoration: [
                'Restore usage and budget',
                'Restore budget only',
                'Keep usage and budget',
              ],
              budgetEnforcement: ['Reject the promotion', 'Cap at the remaining budget'],
              commission: ['Before seller-funded discounts', 'After seller-funded discounts'],
            }}
          />
          <p>{note}</p>
        </Panel>
      ))}
      <Panel title="Combined discount cap">
        <label>
          Largest combined discount (% of the goods)
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            value={value.maximumCombined / 100}
            onChange={(e) =>
              set({ ...value, maximumCombined: Math.round(e.target.valueAsNumber * 100) })
            }
          />
        </label>
        <p>0 is no cap. Free shipping is not counted.</p>
      </Panel>
      {!parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button permission="promotions.manage"
          disabled={!draft || !parsed.success || send.isPending}
          onClick={() =>
            parsed.success &&
            send.mutate(
              { action: 'settings', data: parsed.data },
              {
                onSuccess: () => {
                  committed.current = true;
                  set(undefined);
                },
              },
            )
          }
        >
          Save settings
        </Button>
        {draft && (
          <Button variant="outline" onClick={() => set(undefined)}>
            Discard changes
          </Button>
        )}
      </div>
    </Page>
  );
}
