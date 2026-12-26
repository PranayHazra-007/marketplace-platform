import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { reasons, refundModes, settingsSchema, type Settings as Stored } from '../shared/domain';
import { useReturnsConfig, useSend } from '../shared/service';
import { Checks, Go } from '../shared/UI';

/** Labels an administrator can read. */
const names = {
  allowReturns: 'enabled',
  referenceFormat: 'referenceFormat',
  allowPartialReturns: 'partial',
  allowSeveralItems: 'multipleItems',
  requireAdminApproval: 'adminApproval',
  'latency(ms)': 'latency',
  'defaultReturnWindow(days)': 'returnDays',
  'defaultReplacementWindow(days)': 'replacementDays',
  allowAuthorizedExceptions: 'exceptions',
  alwaysRequireEvidence: 'requireEvidence',
  allowReversePickup: 'reversePickup',
  maximumFailedVisits: 'maximumAttempts',
  allowRescheduling: 'rescheduling',
  requireInspection: 'inspection',
  requireChecklist: 'requireChecklist',
  requireNotesForRejectedUnits: 'rejectionEvidence',
  moveHeldUnitsToQuarantine: 'quarantineHeld',
  allowRestocking: 'restock',
  allowReplacements: 'replacements',
  inspectBeforeReplacement: 'inspectFirst',
  sameSkuReplacement: 'sameSku',
  variantExchange: 'exchange',
  reserveStockAutomatically: 'reserveStock',
  allowRefunds: 'refunds',
  requireRefundApproval: 'refundApproval',
  defaultRefundMethod: 'defaultMode',
  allowPartialRefunds: 'partialRefunds',
  allowWalletRefunds: 'wallet',
  retryLimit: 'retryLimit',
  'refundTarget(days)': 'processingDays',
  commissionReversal: 'commissionReversal',
  refundResponsibility: 'responsibility',
  returnShippingResponsibility: 'shippingResponsibility',
  allowPostSettlementAdjustments: 'postSettlement',
} as const satisfies Record<string, keyof Stored>;
type Name = keyof typeof names;
type View = { [N in Name]: Stored[(typeof names)[N]] };
const view = (s: Stored) =>
  Object.fromEntries(Object.entries(names).map(([k, v]) => [k, s[v]])) as View;
const patch = (d: View) =>
  Object.fromEntries(Object.entries(names).map(([k, v]) => [v, d[k as Name]]));
const sections: { title: string; keys: Name[]; note: string }[] = [
  {
    title: 'General',
    keys: [
      'allowReturns',
      'referenceFormat',
      'allowPartialReturns',
      'allowSeveralItems',
      'requireAdminApproval',
      'latency(ms)',
    ],
    note: 'Without admin approval, eligible requests are approved when they are created.',
  },
  {
    title: 'Eligibility',
    keys: [
      'defaultReturnWindow(days)',
      'defaultReplacementWindow(days)',
      'allowAuthorizedExceptions',
      'alwaysRequireEvidence',
    ],
    note: 'The windows are the starting values of a new policy. Policies and order snapshots decide.',
  },
  {
    title: 'Reverse pickup',
    keys: ['allowReversePickup', 'maximumFailedVisits', 'allowRescheduling'],
    note: 'After the last failed visit, the return becomes an exception that an administrator resolves.',
  },
  {
    title: 'Inspection',
    keys: [
      'requireInspection',
      'requireChecklist',
      'requireNotesForRejectedUnits',
      'moveHeldUnitsToQuarantine',
      'allowRestocking',
    ],
    note: 'Without inspection, received units are accepted. Stock still needs a decision. A policy can require inspection.',
  },
  {
    title: 'Replacement',
    keys: [
      'allowReplacements',
      'inspectBeforeReplacement',
      'sameSkuReplacement',
      'variantExchange',
      'reserveStockAutomatically',
    ],
    note: 'Reserved stock is deducted only when the replacement is dispatched.',
  },
  {
    title: 'Refund',
    keys: [
      'allowRefunds',
      'requireRefundApproval',
      'defaultRefundMethod',
      'allowPartialRefunds',
      'allowWalletRefunds',
      'retryLimit',
      'refundTarget(days)',
    ],
    note: 'Every refund is started by an administrator. The target is information only: nothing runs in the background.',
  },
  {
    title: 'Seller adjustment',
    keys: [
      'commissionReversal',
      'refundResponsibility',
      'returnShippingResponsibility',
      'allowPostSettlementAdjustments',
    ],
    note: 'By reason: the seller pays for wrong or faulty products, and the platform pays for the rest.',
  },
];
export default function Settings() {
  const q = useReturnsConfig();
  const [draft, set] = useState<Stored>();
  const committed = useRef(false);
  const send = useSend();
  if (!q.data) return <Wait query={q} />;
  const { settings, policies, partners, warehouses } = q.data;
  const value = draft ?? settings;
  const parsed = settingsSchema.safeParse(value);
  const parties = ['By reason', 'Seller', 'Platform'];
  return (
    <Page
      title="Return settings"
      description="Simulation settings kept in this browser."
      actions={<Go to="policies">Return policies</Go>}
    >
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      {sections.map(({ title, keys, note }) => (
        <Panel key={title} title={title}>
          {title === 'General' && (
            <Select
              title="Default policy"
              empty=""
              value={value.defaultPolicyId}
              set={(defaultPolicyId) => set({ ...value, defaultPolicyId })}
              options={policies.filter((p) => p.scope === 'Default' && p.active)}
            />
          )}
          {title === 'Reverse pickup' && (
            <div className="cu-fields">
              <Select
                title="Default partner"
                empty=""
                value={value.defaultPartnerId}
                set={(defaultPartnerId) => set({ ...value, defaultPartnerId })}
                options={partners.filter((p) => p.reverse)}
              />
              <Select
                title="Default return warehouse"
                empty=""
                value={value.returnWarehouseId}
                set={(returnWarehouseId) => set({ ...value, returnWarehouseId })}
                options={warehouses}
              />
            </div>
          )}
          <Fields
            data={view(value)}
            set={(d) => set({ ...value, ...patch(d) } as Stored)}
            keys={keys}
            choices={{
              defaultRefundMethod: refundModes,
              commissionReversal: ['Proportional', 'None'],
              refundResponsibility: parties,
              returnShippingResponsibility: parties,
            }}
          />
          {title === 'Eligibility' && (
            <Checks
              title="Reasons offered"
              options={reasons}
              value={value.reasons}
              set={(x) => set({ ...value, reasons: x as Stored['reasons'] })}
            />
          )}
          <p>{note}</p>
        </Panel>
      ))}
      {!parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button permission="returns.manage"
          disabled={!draft || !parsed.success || send.isPending}
          onClick={() =>
            parsed.success &&
            send.mutate(
              { action: 'settings', settings: parsed.data },
              { onSuccess: () => set(undefined) },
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
