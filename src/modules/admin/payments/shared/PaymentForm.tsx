import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, Select, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { failures, outcomes, type FailureCode, type Outcome } from './domain';
import { usePayment, usePaymentConfig, usePayments, useSend } from './service';
import { rupees, toMinor } from './format';

/** The mock payment simulator. Works on any open administrator order with an outstanding amount. */
export function PaymentForm({
  orderId = '',
  wallet = false,
  close,
}: {
  orderId?: string;
  wallet?: boolean;
  close: () => void;
}) {
  const [id, choose] = useState(orderId);
  const [search, find] = useState('');
  const orders = usePayments('pending', { search });
  const config = usePaymentConfig();
  const q = usePayment(id);
  const eligible = orders.data?.rows.filter((r) => r.context?.editable === 'true') ?? [];
  return (
    <Modal title={wallet ? 'Simulate wallet payment' : 'Simulate payment'} close={close}>
      <p>Simulation only. Never enter card numbers, UPI PINs, OTPs or bank credentials.</p>
      {!orderId && (
        <div className="cu-fields">
          <label>
            Find an order with an outstanding amount
            <input type="search" value={search} onChange={(e) => find(e.target.value)} />
          </label>
          <Select
            title="Order"
            empty={
              orders.isFetching
                ? 'Searching…'
                : eligible.length
                  ? 'Choose an order'
                  : 'No eligible orders on this page. Refine the search.'
            }
            value={id}
            set={choose}
            options={eligible.map((r) => ({
              id: String(r.context?.order),
              name:
                r.context?.order +
                ' · ' +
                r.values.Customer +
                ' · ' +
                money(Number(r.context?.outstanding)),
            }))}
          />
        </div>
      )}
      {id &&
        (!q.data || !config.data ? (
          <Wait query={q.data ? config : q} />
        ) : (
          <Charge
            key={id + q.data.figures.outstanding}
            detail={q.data}
            config={config.data}
            wallet={wallet}
            close={close}
          />
        ))}
    </Modal>
  );
}
function Charge({
  detail: d,
  config: c,
  wallet,
  close,
}: {
  detail: NonNullable<ReturnType<typeof usePayment>['data']>;
  config: NonNullable<ReturnType<typeof usePaymentConfig>['data']>;
  wallet: boolean;
  close: () => void;
}) {
  const methods = c.methods.filter(
    (m) =>
      m.active &&
      m.type !== 'Cash on Delivery' &&
      (wallet ? m.type === 'Wallet' : m.type !== 'Wallet'),
  );
  const initial =
    methods.find((m) => m.name === d.payment.method) ??
    methods.find((m) => m.id === c.settings.defaultMethod) ??
    methods[0];
  const outcomeFor = (methodId: string) =>
    c.providers.find((p) => p.types.includes(methods.find((m) => m.id === methodId)?.type ?? ''))
      ?.outcome;
  const [methodId, setMethod] = useState(initial?.id ?? '');
  const [amount, setAmount] = useState(rupees(d.figures.outstanding));
  const [outcome, setOutcome] = useState<Outcome>(() =>
    c.settings.defaultOutcome === 'Success'
      ? (outcomeFor(initial?.id ?? '') ?? 'Success')
      : c.settings.defaultOutcome,
  );
  const [failure, setFailure] = useState<FailureCode>('DECLINED');
  // One key per open form, so a double submission cannot post twice.
  const [key] = useState(() => crypto.randomUUID());
  const send = useSend();
  const allowed = outcomes.filter(
    (o) =>
      (c.settings.simulatePending || o !== 'Pending') &&
      (c.settings.simulateFailure || !['Failed', 'Expired', 'Timeout'].includes(o)),
  );
  if (!d.editable || !d.figures.outstanding)
    return <p role="alert">This order cannot accept another payment.</p>;
  if (!methods.length) return <p role="alert">No active payment method is available.</p>;
  return (
    <form
      className="cu"
      onSubmit={(e) => {
        e.preventDefault();
        const minor = toMinor(amount);
        send.mutate(
          wallet
            ? { action: 'wallet', orderId: d.order.id, amount: minor, key }
            : {
                action: 'initiate',
                orderId: d.order.id,
                methodId,
                amount: minor,
                outcome,
                failure,
                key,
              },
          { onSuccess: close },
        );
      }}
    >
      <p>
        {d.order.id} · {d.order.customer} · Outstanding{' '}
        <strong>{money(d.figures.outstanding)}</strong> of {money(d.figures.obligation)}
      </p>
      <div className="cu-fields">
        {!wallet && (
          <Select
            title="Payment method"
            empty=""
            value={methodId}
            set={setMethod}
            options={methods}
          />
        )}
        <label>
          Amount (INR)
          <input
            type="number"
            required
            min="0.01"
            step="0.01"
            max={rupees(d.figures.outstanding)}
            value={Number.isNaN(amount) ? '' : amount}
            onChange={(e) => setAmount(e.target.valueAsNumber)}
          />
        </label>
        {!wallet && (
          <Select
            title="Simulation outcome"
            empty=""
            value={outcome}
            set={(v) => setOutcome(v as Outcome)}
            options={allowed}
          />
        )}
        {!wallet && outcome === 'Failed' && (
          <Select
            title="Failure reason"
            empty=""
            value={failure}
            set={(v) => setFailure(v as FailureCode)}
            options={Object.entries(failures).map(([id, name]) => ({ id, name }))}
          />
        )}
      </div>
      {!wallet && c.settings.capturePolicy === 'Manual' && (
        <p>
          Manual capture is on. A successful result creates an authorization that you capture
          separately.
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button type="submit" disabled={send.isPending}>
          {send.isPending
            ? 'Processing…'
            : wallet
              ? 'Post wallet payment'
              : 'Start payment attempt'}
        </Button>
      </div>
    </form>
  );
}
