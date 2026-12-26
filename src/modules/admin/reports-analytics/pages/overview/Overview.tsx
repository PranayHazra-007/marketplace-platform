import { Link } from 'react-router-dom';
import { Panel } from '@/modules/admin/customers/shared/UI';
import { ReportPage } from '../../components/ReportPage';
import { root } from '../../constants';
import { useActivity } from '../../hooks/use-analytics';
import { when } from '../../utils/saved';

/** The overview adds the recent activity of the reporting tools to the shared report frame. */
export default function Overview() {
  const q = useActivity();
  return (
    <ReportPage kind="overview">
      <Panel title="Recent report activity">
        {q.data?.length ? (
          <ul className="ra-notes">
            {q.data.map((a) => (
              <li key={a.id}>
                <span>
                  {when(a.at)} · {a.type}: {a.description}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>No report activity yet.</p>
        )}
        <div className="cu-line">
          <Link className="cu-link" to={root + 'saved'}>
            Saved reports
          </Link>
          <Link className="cu-link" to={root + 'scheduled'}>
            Scheduled reports
          </Link>
          <Link className="cu-link" to={root + 'export-history'}>
            Export history
          </Link>
        </div>
      </Panel>
    </ReportPage>
  );
}
