import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { root, type View } from './domain';
import { promotionSource } from './service';
import { sections } from './sections';
import { Go } from './UI';
import { usePromotionActions } from './use-ask';

/** Every promotion list is a filtered view of the same records. */
export function PromotionList({ view }: { view: View }) {
  const [params] = useSearchParams();
  const { dialog, actions } = usePromotionActions(view);
  const s = sections[view];
  return (
    <Page
      title={s.title}
      description={s.description}
      actions={
        <Go to={view + '/create'} variant="default">
          Create {s.singular}
        </Go>
      }
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={promotionSource(view, s.placeholder)}
        initial={Object.fromEntries(params)}
        filters={s.filters}
        columns
        bulk={() => null}
        to={(r) => root + view + '/' + r.id}
        actions={(r) => actions(r)}
      />
      {dialog}
    </Page>
  );
}
