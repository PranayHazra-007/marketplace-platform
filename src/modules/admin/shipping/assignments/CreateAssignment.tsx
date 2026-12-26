import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { useShipping, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function CreateAssignment() {
  const [params] = useSearchParams();
  const wanted = params.get('shipments')?.split(',').filter(Boolean) ?? [];
  const q = useShipping('assignments', { state: 'Unassigned', export: '1' });
  const config = useShippingConfig();
  const { ask, dialog } = useAsk();
  if (!q.data || !config.data) return <Wait query={q.data ? config : q} />;
  const c = config.data;
  const rows = q.data.rows.filter(
    (r) => !wanted.length || wanted.includes(String(r.context?.shipment)),
  );
  return (
    <Page
      title="Assign delivery"
      description="Choose a shipment, then an agent or the partner carrier."
      actions={<Go to="assignments">All assignments</Go>}
    >
      <Panel title="Unassigned shipments">
        {wanted.length > rows.length && (
          <p>
            {wanted.length - rows.length} selected shipments are assigned already or cannot be
            assigned now.
          </p>
        )}
        <Records
          columns={['Shipment', 'Destination', 'Partner', 'Expected', 'Status', 'Assign']}
          empty="Every open shipment is assigned."
          rows={rows.map((r) => ({
            id: r.id,
            cells: [
              <Go key="g" to={'shipments/' + r.context?.shipment}>
                {r.values.Shipment}
              </Go>,
              r.values.City,
              r.values.Partner,
              r.values.Expected || 'Not recorded',
              badge(String(r.values.Shipping)),
              <Button
                key="b"
                size="sm"
                onClick={() =>
                  ask(asks.assign(String(r.context?.shipment), c, String(r.values.Expected ?? '')))
                }
              >
                Assign
              </Button>,
            ],
          }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
