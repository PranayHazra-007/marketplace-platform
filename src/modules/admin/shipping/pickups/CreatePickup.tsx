import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import { shiftDay, todayKey } from '../../dashboard/utils/dates';
import { Records } from '../../payments/shared/UI';
import { root, windows } from '../shared/domain';
import { useSend, useShipping, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';

export default function CreatePickup() {
  const [params] = useSearchParams();
  const config = useShippingConfig();
  const q = useShipping('shipments', {
    status: 'Awaiting Pickup',
    source: 'Shipping',
    export: '1',
  });
  const [ids, pick] = useState(() => params.get('shipments')?.split(',').filter(Boolean) ?? []);
  const [draft, set] = useState<{
    date: string;
    window: string;
    collector: string;
    notes: string;
  }>();
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  if (!config.data || !q.data) return <Wait query={config.data ? q : config} />;
  const { settings: s } = config.data;
  const late = new Date().toTimeString().slice(0, 5) > s.pickupCutoff;
  const form = draft ?? {
    date: shiftDay(todayKey(), late ? 1 : 0),
    window: s.pickupWindow as string,
    collector: '',
    notes: '',
  };
  const rows = q.data.rows;
  const chosen = rows.filter((r) => ids.includes(r.id));
  const first = chosen[0];
  const skipped = ids.length - chosen.length;
  // One pickup has one warehouse and one partner, so the first choice narrows the list.
  const offered = rows.filter(
    (r) =>
      !first ||
      ids.includes(r.id) ||
      (r.context?.warehouse === first.context?.warehouse &&
        r.context?.partner === first.context?.partner),
  );
  return (
    <Page
      title="Create pickup"
      description="Group shipments that leave one warehouse with one partner."
      actions={<Go to="pickups">Cancel</Go>}
    >
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      <Panel title={'Shipments awaiting pickup · ' + chosen.length + ' selected'}>
        {skipped > 0 && (
          <p role="alert">{skipped} selected shipments are not awaiting pickup and were skipped.</p>
        )}
        <Records
          columns={['Select', 'Shipment', 'Warehouse', 'Partner', 'Packages', 'Order']}
          empty="No shipment is awaiting pickup."
          rows={offered.map((r) => ({
            id: r.id,
            cells: [
              <input
                key="c"
                type="checkbox"
                aria-label={'Select ' + r.id}
                checked={ids.includes(r.id)}
                onChange={(e) =>
                  pick(e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id))
                }
              />,
              r.id,
              r.values.Warehouse,
              r.values.Partner,
              r.values.Packages,
              r.values.Order,
            ],
          }))}
        />
      </Panel>
      <Panel title="Schedule">
        <Fields
          data={form}
          set={set}
          keys={['date', 'window', 'collector', 'notes']}
          choices={{ window: windows }}
        />
        <p>
          Same-day pickups close at {s.pickupCutoff}. Pickups can be scheduled up to {s.pickupDays}{' '}
          days ahead.
          {s.requirePacked && ' Every item must be packed in the warehouse first.'}
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button
            disabled={!chosen.length || send.isPending}
            onClick={() =>
              send.mutate(
                {
                  action: 'pickup',
                  ...form,
                  window: form.window as (typeof windows)[number],
                  shipmentIds: chosen.map((r) => r.id),
                },
                {
                  onSuccess: ({ id }) => {
                    committed.current = true;
                    void nav(root + 'pickups/' + id, { replace: true });
                  },
                },
              )
            }
          >
            {send.isPending ? 'Saving…' : 'Schedule pickup'}
          </Button>
        </div>
      </Panel>
    </Page>
  );
}
