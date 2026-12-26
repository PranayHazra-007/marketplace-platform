import { Page, Table, type FilterSpec } from '../../../customers/shared/UI';
import { statuses, root, type Kind, type Section2 } from '../types/domain';
import { kindPaths } from '../types/domain';
import { cmsSource } from '../services/cms-service';
import { useEntryActions } from '../hooks/use-ask';
import { Go } from './Go';

export const common: FilterSpec = {
  status: statuses,
  visibility: ['Visible', 'Not started', 'Expired', 'Not published', 'Hidden'],
  from: 'date',
  to: 'date',
};
/** One list for every kind of content. Each submodule gives its own filters and wording. */
export function EntryList({
  kind,
  section,
  title,
  description,
  placeholder,
  filters,
  noun,
  details = true,
}: {
  kind: Kind;
  section: Section2;
  title: string;
  description: string;
  placeholder: string;
  filters?: FilterSpec;
  noun: string;
  details?: boolean;
}) {
  const { actions, dialog } = useEntryActions();
  const path = kindPaths[kind];
  return (
    <Page
      title={title}
      description={description}
      actions={
        <Go to={path + '/create'} variant="default">
          Create {noun}
        </Go>
      }
    >
      <Table
        resource="customers"
        source={cmsSource(section, placeholder)}
        filters={{ ...common, ...filters }}
        columns
        bulk={() => null}
        to={(r) => root + path + '/' + r.id + (details ? '' : '/edit')}
        actions={(r) => actions(r)}
      />
      {dialog}
    </Page>
  );
}
