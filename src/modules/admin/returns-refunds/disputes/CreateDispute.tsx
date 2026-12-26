import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Page, Panel, Select } from '../../customers/shared/UI';
import { disputeTypes, root, severities, type Dispute, type Evidence } from '../shared/domain';
import { useReturns, useSend } from '../shared/service';
import { EvidenceInput, Go } from '../shared/UI';

export default function CreateDispute() {
  const [params] = useSearchParams();
  const [form, set] = useState({
    returnId: params.get('return') ?? '',
    type: disputeTypes[0] as Dispute['type'],
    severity: 'Medium' as Dispute['severity'],
    description: '',
  });
  const [evidence, attach] = useState<Evidence[]>([]);
  const [initial] = useState(form);
  // Imported returns are read-only, so the approval list holds every return that can be disputed.
  const list = useReturns('approvals', { export: '1' });
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  return (
    <Page
      title="Create return dispute"
      description="Records the disagreement for review. It has no financial effect."
      actions={<Go to="disputes">Cancel</Go>}
    >
      <UnsavedWarning
        dirty={form !== initial || !!evidence.length}
        pending={send.isPending}
        committed={committed}
      />
      <Panel title="Dispute">
        <form
          className="cu"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate(
              { action: 'dispute', ...form, evidence },
              {
                onSuccess: ({ id }) => {
                  committed.current = true;
                  void nav(root + 'disputes/' + id, { replace: true });
                },
              },
            );
          }}
        >
          <div className="cu-fields">
            <Select
              title="Return"
              empty="Choose a return"
              value={form.returnId}
              set={(returnId) => set({ ...form, returnId })}
              options={(list.data?.rows ?? []).map((r) => ({
                id: r.id,
                name: r.id + ' · ' + r.values.Customer + ' · ' + r.values.Status,
              }))}
            />
            <Select
              title="Type"
              empty=""
              value={form.type}
              set={(x) => set({ ...form, type: x as Dispute['type'] })}
              options={disputeTypes}
            />
            <Select
              title="Severity"
              empty=""
              value={form.severity}
              set={(x) => set({ ...form, severity: x as Dispute['severity'] })}
              options={severities}
            />
          </div>
          <label>
            Description
            <textarea
              required
              value={form.description}
              onChange={(e) => set({ ...form, description: e.target.value })}
            />
          </label>
          <EvidenceInput value={evidence} set={attach} />
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <Button type="submit" disabled={!form.returnId || send.isPending}>
              Create dispute
            </Button>
          </div>
        </form>
      </Panel>
    </Page>
  );
}
