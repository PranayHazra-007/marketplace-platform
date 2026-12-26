import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { Overview as Data } from '@/mocks/data/access-query';
import { Metrics, Page, Panel, Wait } from '../../../customers/shared/UI';
import { ChartGrid } from '../../../payments/shared/ChartGrid';
import { one } from '../../../payments/shared/charts';
import { useAccessData } from '../../hooks/use-access';
import { root } from '../../services/access';

const actions = [
  ['Create role', root + 'roles/create'],
  ['Assign roles', root + 'assignments'],
  ['Manage policies', root + 'policies'],
  ['Test access', root + 'simulator'],
  ['Admin users', '/admin/admin-users'],
  ['Access history', root + 'history'],
];

export default function Overview() {
  const query = useAccessData<Data>('access/overview');
  const data = query.data;
  return (
    <Page title="Access overview" description="Who can do what in this admin panel.">
      {!data ? (
        <Wait query={query} />
      ) : (
        <>
          <div className="cu-line">
            {actions.map(([label, to]) => (
              <Button key={to} variant="outline" asChild>
                <Link to={to}>{label}</Link>
              </Button>
            ))}
          </div>
          <Metrics data={data.cards} />
          <ChartGrid charts={Object.keys(data.charts).map((title) => ({ title, series: one }))} data={data.charts} />
          <div className="cu-pair">
            {Object.entries(data.lists).map(([title, items]) => (
              <Panel title={title} key={title}>
                {items.length ? (
                  <ul>
                    {items.map((item) => (
                      <li key={item.id + item.detail}>
                        {item.id.startsWith('role-') ? (
                          <Link className="cu-link" to={root + 'roles/' + item.id}>
                            {item.text}
                          </Link>
                        ) : (
                          item.text
                        )}{' '}
                        <small>{item.detail}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Nothing to show.</p>
                )}
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
