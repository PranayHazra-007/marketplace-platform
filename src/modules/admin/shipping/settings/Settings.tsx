import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { rupees, toMinor } from '../../payments/shared/format';
import { services, settingsSchema, windows, type Settings as Stored } from '../shared/domain';
import { useSend, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';

/** Labels an administrator can read, and rupees in place of paise. */
const view = (s: Stored) => ({
  ...s,
  volumetricDivisor: s.divisor,
  freeShippingAbove: rupees(s.freeAbove),
  defaultCodFee: rupees(s.codFee),
  pickupDaysAhead: s.pickupDays,
  'pickupCutoff(24h)': s.pickupCutoff,
  requirePackedItems: s.requirePacked,
  confirmHandOver: s.confirmPickup,
  thirdPartyDelivery: s.thirdParty,
  assignmentStrategy: s.strategy,
  maximumActivePerAgent: s.maximumActive,
  demonstrationOtp: s.otp,
  allowReattempt: s.reattempt,
  rescheduleDaysAhead: s.rescheduleDays,
  allowReturnToOrigin: s.rto,
  requireApproval: s.requireRtoApproval,
  requireInspection: s.rtoInspection,
  restockAfterInspection: s.restock,
  requireDiscrepancyResolution: s.requireResolution,
  simulatedTracking: s.mockTracking,
  deliveryEstimate: s.estimate,
  delayGraceDays: s.delayDays,
  'latency(ms)': s.latency,
});
type Draft = ReturnType<typeof view>;
const model = (d: Draft) => ({
  ...d,
  divisor: d.volumetricDivisor,
  freeAbove: toMinor(d.freeShippingAbove),
  codFee: toMinor(d.defaultCodFee),
  pickupDays: d.pickupDaysAhead,
  pickupCutoff: d['pickupCutoff(24h)'],
  requirePacked: d.requirePackedItems,
  confirmPickup: d.confirmHandOver,
  thirdParty: d.thirdPartyDelivery,
  strategy: d.assignmentStrategy,
  maximumActive: d.maximumActivePerAgent,
  otp: d.demonstrationOtp,
  reattempt: d.allowReattempt,
  rescheduleDays: d.rescheduleDaysAhead,
  rto: d.allowReturnToOrigin,
  requireRtoApproval: d.requireApproval,
  rtoInspection: d.requireInspection,
  restock: d.restockAfterInspection,
  requireResolution: d.requireDiscrepancyResolution,
  mockTracking: d.simulatedTracking,
  estimate: d.deliveryEstimate,
  delayDays: d.delayGraceDays,
  latency: d['latency(ms)'],
});
const sections: { title: string; keys: (keyof Draft)[]; note: string }[] = [
  {
    title: 'General',
    keys: [
      'defaultService',
      'referenceFormat',
      'awbFormat',
      'weightUnit',
      'dimensionUnit',
      'multiPackage',
      'partialShipments',
    ],
    note: 'Formats apply to new shipments. Partial shipments also need partial fulfillment in Order Settings.',
  },
  {
    title: 'Shipping rates · INR',
    keys: ['volumetricDivisor', 'rounding', 'freeShippingAbove', 'defaultCodFee'],
    note: 'A partner divisor and a rate value come first. Enter 0 to turn off free shipping.',
  },
  {
    title: 'Pickup',
    keys: [
      'pickupWindow',
      'pickupDaysAhead',
      'pickupCutoff(24h)',
      'requirePackedItems',
      'confirmHandOver',
    ],
    note: 'After the cutoff, the earliest pickup date is the next day.',
  },
  {
    title: 'Delivery',
    keys: [
      'platformDelivery',
      'thirdPartyDelivery',
      'assignmentStrategy',
      'maximumActivePerAgent',
      'requireProof',
      'demonstrationOtp',
    ],
    note: 'The OTP is a fixed demonstration value. No message is sent and no real OTP is stored.',
  },
  {
    title: 'Failed delivery',
    keys: ['maximumAttempts', 'allowReattempt', 'rescheduleDaysAhead', 'requireFailureNotes'],
    note: 'After the last attempt, only a return to origin remains.',
  },
  {
    title: 'Return to origin',
    keys: [
      'allowReturnToOrigin',
      'requireApproval',
      'requireInspection',
      'restockAfterInspection',
      'requireDiscrepancyResolution',
    ],
    note: 'Without inspection, every received unit is accepted.',
  },
  {
    title: 'Tracking',
    keys: ['simulatedTracking', 'deliveryEstimate', 'delayGraceDays', 'latency(ms)'],
    note: 'A shipment is delayed when today is later than the promised date plus the grace days.',
  },
];
export default function Settings() {
  const q = useShippingConfig();
  const [draft, set] = useState<Draft>();
  const committed = useRef(false);
  const send = useSend();
  if (!q.data) return <Wait query={q} />;
  const { settings, partners, rates, warehouses } = q.data;
  const value = draft ?? view(settings);
  const parsed = settingsSchema.safeParse(model(value));
  return (
    <Page
      title="Shipping settings"
      description="Simulation settings kept in this browser. No courier credentials are stored."
      actions={<Go to="partners">Shipping partners</Go>}
    >
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      {sections.map(({ title, keys, note }) => (
        <Panel key={title} title={title}>
          {title === 'General' && (
            <Select
              title="Default partner"
              empty="None"
              value={value.defaultPartnerId}
              set={(defaultPartnerId) => set({ ...value, defaultPartnerId })}
              options={partners.filter((p) => p.active)}
            />
          )}
          {title.startsWith('Shipping rates') && (
            <Select
              title="Fallback rate"
              empty="None"
              value={value.defaultRateId}
              set={(defaultRateId) => set({ ...value, defaultRateId })}
              options={rates.filter((r) => r.active)}
            />
          )}
          {title === 'Return to origin' && (
            <Select
              title="Default return warehouse"
              empty="First available"
              value={value.returnWarehouseId}
              set={(returnWarehouseId) => set({ ...value, returnWarehouseId })}
              options={warehouses.filter((w) => w.returns)}
            />
          )}
          <Fields
            data={value}
            set={set}
            keys={keys}
            choices={{
              defaultService: services,
              weightUnit: ['kg', 'g'],
              dimensionUnit: ['cm'],
              rounding: ['Round up', 'Round to nearest'],
              pickupWindow: windows,
              assignmentStrategy: ['Manual', 'Least busy agent'],
              deliveryEstimate: ['PIN rule, then zone', 'Zone only'],
            }}
          />
          <p>{note}</p>
        </Panel>
      ))}
      {!parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      <div className="cu-line">
        <Button permission="shipping.manage"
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
