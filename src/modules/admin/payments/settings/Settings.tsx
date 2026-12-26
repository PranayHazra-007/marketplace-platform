import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { outcomes, settingsSchema, type Outcome, type SettingsView } from '../shared/domain';
import { usePaymentConfig, useSend } from '../shared/service';
import { Go } from '../shared/UI';
import { rupees, toMinor } from '../shared/format';
import { MethodForm } from '../methods/MethodForm';

type Draft = Omit<SettingsView, 'minimum' | 'maximum' | 'tolerance'> & {
  minimumPayment: number;
  maximumPayment: number;
  matchingTolerance: number;
  cashOnDelivery: boolean;
  customerWallet: boolean;
};
const view = ({ minimum, maximum, tolerance, ...s }: SettingsView): Draft => ({
  ...s,
  minimumPayment: rupees(minimum),
  maximumPayment: rupees(maximum),
  matchingTolerance: rupees(tolerance),
  cashOnDelivery: s.allowCOD,
  customerWallet: s.wallet,
});
function model({
  minimumPayment,
  maximumPayment,
  matchingTolerance,
  cashOnDelivery,
  customerWallet,
  ...s
}: Draft): SettingsView {
  return {
    ...s,
    minimum: toMinor(minimumPayment),
    maximum: toMinor(maximumPayment),
    tolerance: toMinor(matchingTolerance),
    allowCOD: cashOnDelivery,
    wallet: customerWallet,
  };
}
const sections: Record<string, (keyof Draft)[]> = {
  'General · INR': ['minimumPayment', 'maximumPayment', 'referenceFormat'],
  'Online payments': ['online', 'capturePolicy', 'expiryMinutes', 'retryLimit', 'partial'],
  'Cash on Delivery': ['cashOnDelivery', 'confirmCollection', 'confirmRemittance'],
  Wallet: ['customerWallet', 'walletPartial', 'walletSplit', 'walletRule'],
  Reconciliation: ['frequency', 'matchingTolerance', 'requireReason', 'requireReview'],
  Simulation: ['defaultOutcome', 'latency', 'simulateFailure', 'simulatePending'],
};
const notes: Record<string, string> = {
  'General · INR': 'Use {ORDER} once in the reference format. It applies to new orders.',
  'Online payments': 'Manual capture turns a successful result into an authorization.',
  'Cash on Delivery': 'The enable switch is the same setting as Allow COD in Order Settings.',
  Wallet: 'The enable switch is the same setting as Wallet in Customer Settings.',
  Reconciliation: 'Frequency is a reminder label. No batch runs automatically.',
  Simulation: 'Latency is in milliseconds, up to 5000.',
};
export default function Settings() {
  const q = usePaymentConfig();
  const [draft, set] = useState<Draft>();
  const [limitsDirty, setLimitsDirty] = useState(false);
  const committed = useRef(false);
  const send = useSend();
  if (!q.data) return <Wait query={q} />;
  const { settings, methods, providers } = q.data;
  const value = draft ?? view(settings);
  const next = model(value);
  const parsed = settingsSchema.safeParse(next);
  const cod = methods.find((m) => m.type === 'Cash on Delivery');
  return (
    <Page
      title="Payment settings"
      description="Simulation settings kept in this browser. No gateway keys or credentials are stored."
      actions={<Go to="methods">Payment methods</Go>}
    >
      <UnsavedWarning
        dirty={!!draft || limitsDirty}
        pending={send.isPending}
        committed={committed}
      />
      {Object.entries(sections).map(([title, keys]) => (
        <Panel key={title} title={title}>
          {title.startsWith('General') && (
            <Select
              title="Default payment method"
              empty=""
              value={value.defaultMethod}
              set={(defaultMethod) => set({ ...value, defaultMethod })}
              options={methods.filter((m) => m.active)}
            />
          )}
          <Fields
            data={value}
            set={set}
            keys={keys}
            choices={{
              capturePolicy: ['Automatic', 'Manual'],
              walletRule: ['Active customers', 'Verified customers'],
              frequency: ['Manual', 'Daily', 'Weekly', 'Monthly'],
              defaultOutcome: outcomes,
            }}
          />
          <p>{notes[title]}</p>
        </Panel>
      ))}
      {!parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      <div className="cu-line">
        <Button permission="payments.manage"
          disabled={!draft || !parsed.success || send.isPending}
          onClick={() =>
            send.mutate({ action: 'settings', settings: next }, { onSuccess: () => set(undefined) })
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
      {cod && (
        <MethodForm
          key={cod.updatedAt}
          method={cod}
          config={q.data}
          onLimitsDirty={setLimitsDirty}
        />
      )}
      <Panel title="Mock providers">
        <p>
          Provider changes save immediately. A provider outcome is preselected when the default
          outcome above is Success.
        </p>
        {providers.map((p) => {
          const save = (patch: { active?: boolean; outcome?: Outcome }) =>
            send.mutate({
              action: 'provider',
              id: p.id,
              active: p.active,
              outcome: p.outcome,
              ...patch,
            });
          return (
            <div key={p.id} className="cu-line border-b pb-3">
              <span>
                {p.name} · {p.types.join(', ')}
              </span>
              <label className="cu-check">
                <input
                  type="checkbox"
                  checked={p.active}
                  disabled={send.isPending}
                  onChange={(e) => save({ active: e.target.checked })}
                />
                Active
              </label>
              {!['provider-wallet', 'provider-cod'].includes(p.id) && (
                <Select
                  title="Simulated outcome"
                  empty=""
                  value={p.outcome}
                  set={(o) => save({ outcome: o as Outcome })}
                  options={outcomes}
                />
              )}
            </div>
          );
        })}
      </Panel>
    </Page>
  );
}
