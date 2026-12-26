import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Fields, Modal, Page, Panel, Select, Table, Wait } from '../../customers/shared/UI';
import { Checker } from '../shared/Checker';
import { ruleSchema, type Command, type Config, type RuleInput } from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource, useRecord, useSend, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

type Bulk = Extract<Command, { action: 'rules' }>;
const changes: Bulk['change'][] = [
  'Enable',
  'Disable',
  'Allow COD',
  'Stop COD',
  'Allow reverse',
  'Stop reverse',
];
const blank: RuleInput = {
  id: '',
  pin: '',
  city: '',
  district: '',
  state: '',
  country: 'India',
  zoneId: '',
  warehouseId: '',
  partnerId: '',
  standard: true,
  express: false,
  cod: true,
  reverse: true,
  days: 0,
  maximumGrams: 30000,
  active: true,
  reason: '',
};
export default function Serviceability() {
  const [params] = useSearchParams();
  const config = useShippingConfig();
  const { ask, dialog } = useAsk();
  const [editing, edit] = useState<string>();
  if (!config.data) return <Wait query={config} />;
  const change = (ids: string[], name: Bulk['change'], done?: () => void) =>
    ask({
      title: name + ' · ' + ids.length + (ids.length === 1 ? ' rule' : ' rules'),
      description: 'Existing shipments keep their recorded zone and charges.',
      destructive: name === 'Disable',
      data: name === 'Disable' ? { reason: '' } : undefined,
      submit: (d) => ({ action: 'rules', ids, change: name, reason: String(d.reason ?? '') }),
      done,
    });
  return (
    <Page
      title="PIN code serviceability"
      description="Only configured PIN codes are serviceable. These rules are demonstration data, not courier coverage."
      actions={
        <>
          <Go to="serviceability/import">Import CSV</Go>
          <Button permission="shipping.create" onClick={() => edit('')}>Add PIN rule</Button>
        </>
      }
    >
      <Checker config={config.data} title="Check a delivery" />
      <Table
        key={params.toString()}
        resource="customers"
        source={shippingSource('serviceability', 'PIN, city, district or state')}
        initial={Object.fromEntries(params)}
        filters={{
          city: 'options',
          region: 'options',
          zone: 'options',
          partner: 'options',
          cod: yesNo,
          reverse: yesNo,
          express: yesNo,
          state: ['Active', 'Disabled'],
        }}
        columns
        bulk={(ids, clear) =>
          changes.map((name) => (
            <Button
              key={name}
              variant={name === 'Disable' ? 'destructive' : 'outline'}
              onClick={() => change(ids, name, clear)}
            >
              {name}
            </Button>
          ))
        }
        actions={(r) => ({
          Edit: () => edit(r.id),
          [r.context?.active ? 'Disable' : 'Enable']: () =>
            change([r.id], r.context?.active ? 'Disable' : 'Enable'),
          'Allow COD': r.values.COD === 'No' && (() => change([r.id], 'Allow COD')),
          'Stop COD': r.values.COD === 'Yes' && (() => change([r.id], 'Stop COD')),
        })}
      />
      {editing !== undefined && (
        <RuleDialog id={editing} config={config.data} close={() => edit(undefined)} />
      )}
      {dialog}
    </Page>
  );
}
function RuleDialog({ id, config, close }: { id: string; config: Config; close: () => void }) {
  const q = useRecord('shipping-serviceability', id);
  return (
    <Modal title={id ? 'Edit PIN rule' : 'Add PIN rule'} close={close}>
      {id && !q.data ? (
        <Wait query={q} />
      ) : (
        <RuleForm rule={q.data ?? blank} config={config} close={close} />
      )}
    </Modal>
  );
}
function RuleForm({ rule, config, close }: { rule: RuleInput; config: Config; close: () => void }) {
  const [d, set] = useState({
    ...rule,
    estimatedDays: rule.days,
    'maximumWeight(g)': rule.maximumGrams,
    restrictionReason: rule.reason,
  });
  const send = useSend();
  const parsed = ruleSchema.safeParse({
    ...d,
    days: d.estimatedDays,
    maximumGrams: d['maximumWeight(g)'],
    reason: d.restrictionReason,
  });
  return (
    <form
      className="cu"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.success)
          send.mutate({ action: 'rule', data: parsed.data }, { onSuccess: close });
      }}
    >
      <Panel>
        <Fields data={d} set={set} keys={['pin', 'city', 'district', 'state', 'country']} />
        <div className="cu-fields">
          <Select
            title="Zone"
            empty="Match automatically"
            value={d.zoneId}
            set={(zoneId) => set({ ...d, zoneId })}
            options={config.zones}
          />
          <Select
            title="Origin warehouse"
            empty="All warehouses"
            value={d.warehouseId}
            set={(warehouseId) => set({ ...d, warehouseId })}
            options={config.warehouses}
          />
          <Select
            title="Partner"
            empty="All partners"
            value={d.partnerId}
            set={(partnerId) => set({ ...d, partnerId })}
            options={config.partners}
          />
        </div>
        <Fields
          data={d}
          set={set}
          keys={[
            'estimatedDays',
            'maximumWeight(g)',
            'restrictionReason',
            'standard',
            'express',
            'cod',
            'reverse',
            'active',
          ]}
        />
        <p>Enter 0 days to use the zone estimate. A disabled rule needs a restriction reason.</p>
      </Panel>
      {!parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button type="submit" disabled={!parsed.success || send.isPending}>
          {send.isPending ? 'Saving…' : 'Save rule'}
        </Button>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
