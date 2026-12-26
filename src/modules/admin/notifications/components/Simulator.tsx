import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, Select } from '../../customers/shared/UI';
import { variableDefs } from '../constants';
import { useConfig, useRecipients, useSend } from '../hooks/use-notifications';
import type { RecipientType } from '../types';

const nameKeys = new Set([
  'customerName',
  'sellerName',
  'deliveryAgentName',
  'platformName',
  'supportEmail',
]);
const numeric = new Set(['orderTotal', 'paymentAmount', 'refundAmount', 'stockQuantity']);
function Who({
  type,
  value,
  set,
}: {
  type: RecipientType;
  value: string;
  set: (id: string) => void;
}) {
  const [term, setTerm] = useState('');
  const q = useRecipients(type, term);
  return (
    <div className="grid gap-1">
      <label>
        {type} of the event (search)
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} />
      </label>
      <Select
        title={type}
        empty="None"
        value={value}
        options={(q.data ?? []).map((h) => ({ id: h.id, name: h.name }))}
        set={set}
      />
    </div>
  );
}
/** Makes a mock business event for rules whose source module does not produce it yet, or to test one. */
export function SimulatorDialog({ close, event: first }: { close: () => void; event?: string }) {
  const config = useConfig();
  const send = useSend('Event added. Use Process business events to run the rules.');
  const [type, setType] = useState(first ?? 'Order created');
  const [customerId, setCustomer] = useState('');
  const [sellerId, setSeller] = useState('');
  const [agentId, setAgent] = useState('');
  const [data, setData] = useState<Record<string, string>>({});
  const keys = (config.data?.eventVariables[type] ?? []).filter((k) => !nameKeys.has(k));
  return (
    <Modal title="Event simulator" close={close}>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = Object.fromEntries(
            Object.entries(data)
              .filter(([k, v]) => keys.includes(k) && v !== '')
              .map(([k, v]) => [k, numeric.has(k) ? Number(v) : v]),
          );
          send.mutate(
            {
              action: 'simulateEvent',
              event: { type: type as never, customerId, sellerId, agentId, data: clean },
            },
            { onSuccess: close },
          );
        }}
      >
        <p>
          The event is marked as simulated. It does not change any order, payment, stock or other
          record. It waits for the next event processing.
        </p>
        <Select
          title="Event"
          empty=""
          value={type}
          options={config.data?.eventTypes ?? []}
          set={(x) => {
            setType(x);
            setData({});
          }}
        />
        <Who type="Customer" value={customerId} set={setCustomer} />
        <Who type="Seller" value={sellerId} set={setSeller} />
        <Who type="Delivery Agent" value={agentId} set={setAgent} />
        <div className="cu-fields">
          {keys.map((k) => (
            <label key={k}>
              {variableDefs.find((v) => v.key === k)?.label ?? k}
              <input
                type={numeric.has(k) ? 'number' : 'text'}
                value={data[k] ?? ''}
                placeholder={variableDefs.find((v) => v.key === k)?.sample}
                onChange={(e) => setData({ ...data, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            Add event
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
