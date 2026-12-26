import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table, Wait } from '../../customers/shared/UI';
import { Checker } from '../shared/Checker';
import { rateTypes, root } from '../shared/domain';
import { shippingSource, useSend, useShippingConfig } from '../shared/service';
import { Go, Tabs } from '../shared/UI';

export default function Rates() {
  const [params, set] = useSearchParams();
  const config = useShippingConfig();
  const send = useSend();
  if (!config.data) return <Wait query={config} />;
  const { rates } = config.data;
  const calculator = params.get('tab') === 'Calculator';
  return (
    <Page
      title="Shipping rates"
      description="Mock commercial rates. They are not carrier quotes or tax rules."
      actions={
        <Go to="rates/create" variant="default">
          Create rate
        </Go>
      }
    >
      <Tabs
        label="Rate views"
        names={['Rates', 'Calculator']}
        value={calculator ? 'Calculator' : 'Rates'}
        set={(tab) => set({ tab })}
      />
      {calculator ? (
        <Checker config={config.data} title="Shipping calculator" />
      ) : (
        <Table
          resource="customers"
          source={shippingSource('rates', 'Rate name')}
          filters={{
            type: rateTypes,
            partner: 'options',
            zone: 'options',
            state: ['Active', 'Inactive', 'Scheduled', 'Expired'],
          }}
          columns
          to={(r) => root + 'rates/' + r.id + '/edit'}
          actions={(r) => {
            const rate = rates.find((x) => x.id === r.id);
            return {
              [rate?.active ? 'Disable' : 'Enable']:
                !!rate &&
                (() => send.mutate({ action: 'rate', data: { ...rate, active: !rate.active } })),
            };
          }}
        />
      )}
      {!calculator && (
        <div className="cu-line">
          <p>
            The lowest priority number wins, then the most specific scope: partner, zone, service,
            warehouse. The fallback rate from Shipping Settings applies last.
          </p>
          <Button variant="outline" onClick={() => set({ tab: 'Calculator' })}>
            Open calculator
          </Button>
        </div>
      )}
    </Page>
  );
}
