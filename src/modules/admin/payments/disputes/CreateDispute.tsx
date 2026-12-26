import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Facts, Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { disputeTypes, root, severities, type PaymentDetail } from '../shared/domain';
import { usePayment, useSend } from '../shared/service';
import { Go } from '../shared/UI';
import { rupees, toMinor } from '../shared/format';

export default function CreateDispute() {
  const [params, set] = useSearchParams();
  const reference = params.get('reference') ?? '';
  const [input, type] = useState(reference);
  const q = usePayment(reference);
  return (
    <Page title="Create payment dispute" actions={<Go to="disputes">Cancel</Go>}>
      <Panel title="Payment">
        <form
          className="cu-line"
          onSubmit={(e) => {
            e.preventDefault();
            set({ reference: input.trim() });
          }}
        >
          <label className="cu-search">
            Transaction, payment or order reference
            <input value={input} onChange={(e) => type(e.target.value)} />
          </label>
          <Button type="submit" variant="outline" disabled={!input.trim()}>
            Find payment
          </Button>
        </form>
      </Panel>
      {reference &&
        (q.data ? (
          <Form
            key={reference}
            detail={q.data}
            reference={reference}
            suggested={params.get('type') ?? ''}
          />
        ) : (
          <Wait query={q} />
        ))}
    </Page>
  );
}
function Form({
  detail: d,
  reference,
  suggested,
}: {
  detail: PaymentDetail;
  reference: string;
  suggested: string;
}) {
  const t = d.transaction ?? d.transactions.at(-1);
  const limit = t?.amount ?? d.figures.obligation;
  const start = {
    type: (disputeTypes.find((x) => x === suggested) ??
      disputeTypes[0]) as (typeof disputeTypes)[number],
    severity: 'Medium' as (typeof severities)[number],
    amount: rupees(limit),
    description: '',
    evidence: '',
  };
  const [draft, set] = useState<typeof start>();
  const v = draft ?? start;
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  return (
    <Panel title="Dispute">
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      <Facts
        data={{
          Payment: d.payment.reference,
          Transaction: t?.id ?? 'None',
          Order: d.order.id,
          Customer: d.order.customer,
          'Maximum disputed amount': money(limit),
        }}
      />
      <Fields
        data={v}
        set={set}
        keys={['type', 'severity', 'amount', 'description', 'evidence']}
        choices={{ type: disputeTypes, severity: severities }}
      />
      <p>Evidence is a fictional file name or note. Do not enter personal or payment details.</p>
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button
          disabled={send.isPending || !v.description.trim()}
          onClick={() =>
            send.mutate(
              { action: 'dispute', ...v, reference, amount: toMinor(v.amount) },
              {
                onSuccess: (r) => {
                  committed.current = true;
                  nav(root + 'disputes/' + r.id, { replace: true });
                },
              },
            )
          }
        >
          Create dispute
        </Button>
      </div>
    </Panel>
  );
}
