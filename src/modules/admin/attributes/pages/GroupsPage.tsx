import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SearchInput } from '@/components/forms/SearchInput';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { AttributePage, ConfirmAction, Section } from '../components/Common';
import { attributesPath } from '../constants';
import { attributeQueries, useAttributeMutation } from '../hooks/use-attributes';
import { attributeService } from '../services/attributes';
import type { Group } from '../types';

export default function GroupsPage() {
  const query = useQuery(attributeQueries.groups());
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [pending, setPending] = useState<{ group: Group; remove: boolean } | null>(null);
  const mutation = useAttributeMutation(
    async ({ group, remove }: { group: Group; remove: boolean }) =>
      remove
        ? attributeService.deleteGroup(group.id)
        : attributeService.saveGroup(
            {
              name: group.name,
              code: group.code,
              description: group.description,
              order: group.order,
              active: !group.active,
            },
            group.id,
          ),
    'Group updated',
  );
  const groups =
    query.data?.filter(
      (item) =>
        (filter === 'all' || item.active === (filter === 'active')) &&
        [item.name, item.code].some((field) =>
          field.toLowerCase().includes(term.trim().toLowerCase()),
        ),
    ) ?? [];
  return (
    <AttributePage
      title="Attribute groups"
      description="Organize product fields into sections."
      actions={
        <Button asChild>
          <Link to={attributesPath + '/groups/create'}>
            <Plus /> Create group
          </Link>
        </Button>
      }
    >
      <Section title="Group directory">
        <div className="attribute-inline">
          <SearchInput
            aria-label="Search attribute groups"
            placeholder="Search name or code…"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
          <FilterDropdown
            aria-label="Filter group status"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </FilterDropdown>
        </div>
        {query.isPending ? (
          <LoadingSkeleton label="Loading groups" />
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        ) : !groups.length ? (
          <EmptyState
            title="No groups found"
            description="Adjust filters or create an attribute group."
          />
        ) : (
          <div className="attribute-stack">
            {groups.map((group) => (
              <details className="attribute-preview-group" key={group.id}>
                <summary>
                  <strong>{group.name}</strong>
                  <span>
                    {group.code} · {group.count} attributes
                  </span>
                  <StatusBadge status={group.active ? 'Active' : 'Inactive'} />
                </summary>
                <div className="attribute-stack">
                  {group.description && <p>{group.description}</p>}
                  <p className="muted">
                    {group.categories.length
                      ? 'Associated categories: ' +
                        group.categories.map(({ name }) => name).join(', ')
                      : 'No associated categories.'}
                  </p>
                  {group.attributes.length > 0 && (
                    <ul className="attribute-chips">
                      {group.attributes.map((item) => (
                        <li key={item.id}>
                          <Link className="attribute-link" to={attributesPath + '/' + item.id}>
                            {item.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="attribute-inline">
                    <Button asChild variant="outline">
                      <Link to={attributesPath + '/groups/' + group.id + '/edit'}>
                        Edit and assign attributes
                      </Link>
                    </Button>
                    <Button permission="catalog.attributes.update" variant="outline" onClick={() => setPending({ group, remove: false })}>
                      {group.active ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button permission="catalog.attributes.delete" variant="ghost" onClick={() => setPending({ group, remove: true })}>
                      Delete group
                    </Button>
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </Section>
      {pending && (
        <ConfirmAction
          title={
            (pending.remove ? 'Delete' : pending.group.active ? 'Deactivate' : 'Activate') +
            ' ' +
            pending.group.name +
            '?'
          }
          description={
            pending.remove ? 'Groups with assigned attributes cannot be deleted.' : undefined
          }
          pending={mutation.isPending}
          error={mutation.error?.message}
          onClose={() => {
            mutation.reset();
            setPending(null);
          }}
          onConfirm={() =>
            mutation.mutate(pending, {
              onSuccess: () => {
                mutation.reset();
                setPending(null);
              },
            })
          }
        />
      )}
    </AttributePage>
  );
}
