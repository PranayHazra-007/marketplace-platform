import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { root, scopes } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { Go, useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Policies() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Return policies"
      description="A product policy comes first, then the nearest category, then the seller, then the default policy."
      actions={
        <Go to="policies/create" variant="default">
          Create policy
        </Go>
      }
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('policies', 'Policy, code or target')}
        initial={initial}
        filters={{ scope: scopes, state: ['Active', 'Inactive', 'Scheduled', 'Expired'] }}
        columns
        to={(r) => root + 'policies/' + r.id}
        actions={(r) => ({
          Edit: root + 'policies/' + r.id + '/edit',
          Activate:
            !r.context?.active && (() => ask(asks.activate(r.id, String(r.values.Policy), true))),
          Deactivate:
            !!r.context?.active &&
            !r.context.default &&
            (() => ask(asks.activate(r.id, String(r.values.Policy), false))),
        })}
      />
      {dialog}
    </Page>
  );
}
