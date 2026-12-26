import { Page, Table } from '../../customers/shared/UI';
import { reportReasons, reportStatuses, root, severities } from '../shared/domain';
import { asks } from '../shared/asks';
import { reviewsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useAsk, pathOf } from '../shared/use-ask';

export default function Reported() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Reported reviews"
      description="A report is an allegation. It never removes a review, and several reports do not prove a violation."
    >
      <Table
        key={key}
        resource="customers"
        source={reviewsSource('reported', 'Report, review, reporter, reason or subject')}
        initial={initial}
        filters={{
          status: reportStatuses,
          reason: reportReasons,
          severity: severities,
          moderator: 'text',
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'reported/' + r.id}
        actions={(r) => {
          const open = ['Open', 'Under Review'].includes(String(r.values['Report status']));
          const id = r.id;
          return {
            'View report details': root + 'reported/' + id,
            'View original review': root + pathOf(r.context?.kind ?? 'product') + r.context?.review,
            'Assign moderator':
              open && (() => ask(asks.step(id, 'assign', 'Assign moderator for'))),
            'Start investigation':
              r.values['Report status'] === 'Open' &&
              (() => ask(asks.step(id, 'investigate', 'Start investigation of'))),
            'Resolve report': open && (() => ask(asks.resolve(id))),
            'Dismiss report': open && (() => ask(asks.step(id, 'dismiss', 'Dismiss report'))),
            'Reopen case': !open && (() => ask(asks.step(id, 'reopen', 'Reopen report'))),
            'View report history': root + 'reported/' + id + '?tab=Activity Timeline',
          };
        }}
      />
      {dialog}
    </Page>
  );
}
