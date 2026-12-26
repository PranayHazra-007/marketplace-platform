import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowDownUp, ArrowUp, Download, Layers3, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { queryCategories } from '@/modules/admin/categories/hooks/use-categories';
import { formatDate } from '@/utils/format';
import { AttributeActions } from '../components/attributes/AttributeActions';
import { AttributePage, AttributePagination, ConfirmAction, Section } from '../components/Common';
import {
  attributeActionLabels,
  attributeActions,
  attributesPath,
  inputLabels,
  inputTypes,
} from '../constants';
import {
  allAttributeQuery,
  attributeQueries,
  attributesKey,
  defaultFilters,
  useAttributeMutation,
} from '../hooks/use-attributes';
import { attributeService } from '../services/attributes';
import type { AttributeAction, AttributeFilters, AttributeSort } from '../types';
import { exportAttributes } from '../utils/export';
import { isChoice } from '../utils/domain';

const summaryKeys = [
  ['total', 'Total attributes'],
  ['active', 'Active attributes'],
  ['inactive', 'Inactive attributes'],
  ['groups', 'Attribute groups'],
  ['variants', 'Variant-enabled'],
  ['filterable', 'Filterable attributes'],
  ['unmapped', 'Unmapped attributes'],
] as const;
const columns: [AttributeSort, string][] = [
  ['name', 'Attribute name'],
  ['code', 'Code'],
  ['groupName', 'Group'],
  ['inputType', 'Input type'],
  ['valuesCount', 'Values'],
  ['categoryCount', 'Categories'],
  ['required', 'Required'],
  ['filterable', 'Filterable'],
  ['variant', 'Variant eligible'],
  ['active', 'Status'],
  ['updatedAt', 'Last updated'],
];
const yes = (value: boolean) => (value ? 'Yes' : '—');

export default function AttributesPage() {
  const [params] = useSearchParams();
  return params.get('view') === 'values' ? <ValueDirectory /> : <AttributeDirectory />;
}
function ValueDirectory() {
  const all = useQuery(allAttributeQuery());
  const [term, setTerm] = useState('');
  const rows =
    all.data?.filter(
      (item) =>
        isChoice(item.inputType) &&
        [item.name, item.code, item.slug].some((field) =>
          field.toLowerCase().includes(term.toLowerCase().trim()),
        ),
    ) ?? [];
  return (
    <AttributePage
      title="Attribute values"
      description="Choose a selectable attribute to manage its predefined options."
    >
      <Section title="Selectable attributes">
        <SearchInput
          aria-label="Find a selectable attribute"
          placeholder="Find a selectable attribute…"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        {all.isPending ? (
          <LoadingSkeleton label="Loading selectable attributes" />
        ) : all.isError ? (
          <ErrorState message={all.error.message} onRetry={() => void all.refetch()} />
        ) : rows.length ? (
          <ul className="attribute-record-list">
            {rows.map((item) => (
              <li key={item.id}>
                <Link className="attribute-link" to={attributesPath + '/' + item.id + '/values'}>
                  {item.name}
                </Link>
                <span className="muted">
                  {inputLabels[item.inputType]} · {item.valuesCount} values
                </span>
                <StatusBadge status={item.active ? 'Active' : 'Inactive'} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No selectable attributes"
            description="Try another search or create a selectable attribute."
          />
        )}
      </Section>
    </AttributePage>
  );
}

function AttributeDirectory() {
  const client = useQueryClient(),
    navigate = useNavigate();
  const [filter, setFilter] = useState(defaultFilters);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<{ ids: string[]; action: AttributeAction } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const summary = useQuery(attributeQueries.summary()),
    list = useQuery(attributeQueries.list(filter)),
    groups = useQuery(attributeQueries.groups()),
    categories = useQuery(queryCategories.tree());
  const action = useAttributeMutation(
    ({ ids, action }: { ids: string[]; action: AttributeAction }) =>
      attributeService.action(ids, action),
    'Attributes updated',
  );
  const duplicate = useAttributeMutation(attributeService.duplicate, 'Attribute duplicated');
  const all = useRef<HTMLInputElement>(null);
  const ids = list.data?.items.map(({ id }) => id) ?? [];
  const count = ids.filter((id) => selected.has(id)).length;
  useEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && count < ids.length;
  }, [count, ids.length]);

  const update = (value: Partial<AttributeFilters>, reset = false) => {
    setFilter((current) => ({ ...current, ...value, ...(reset ? { page: 1 } : {}) }));
    if (reset) setSelected(new Set());
  };
  function choose(ids: string[], value: boolean) {
    setSelected((previous) => {
      const result = new Set(previous);
      ids.forEach((id) => {
        if (value) result.add(id);
        else result.delete(id);
      });
      return result;
    });
  }
  async function refresh() {
    setRefreshing(true);
    try {
      await client.refetchQueries(
        { queryKey: attributesKey, type: 'active' },
        { throwOnError: true },
      );
      setSelected(new Set());
      toast.success('Attributes refreshed');
    } catch {
      toast.error('Unable to refresh attributes.');
    } finally {
      setRefreshing(false);
    }
  }
  async function exportCsv() {
    setExporting(true);
    try {
      await exportAttributes(filter);
      toast.success('Attribute report downloaded');
    } catch {
      toast.error('Unable to export attributes.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <AttributePage
      title="Attributes & variants"
      description="Manage reusable product fields and category-specific specifications."
      actions={
        <>
          <Button
            variant="outline"
            size="icon"
            disabled={refreshing}
            aria-label="Refresh attributes"
            onClick={() => void refresh()}
          >
            <RefreshCw className={refreshing ? 'spin' : undefined} />
          </Button>
          <Button permission="catalog.attributes.export" variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
            <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
          <Button asChild>
            <Link to={attributesPath + '/create'}>
              <Plus /> Create attribute
            </Link>
          </Button>
        </>
      }
    >
      {summary.isError ? (
        <ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} />
      ) : (
        <section className="attribute-metrics" aria-label="Attribute summary">
          {summaryKeys.map(([key, label]) =>
            summary.data ? (
              <article key={key} className="surface stat-card">
                <div className="stat-top">
                  <span className="stat-icon tone-blue">
                    <Layers3 />
                  </span>
                  <h2>{label}</h2>
                </div>
                <div className="stat-value">{summary.data[key]}</div>
              </article>
            ) : (
              <LoadingSkeleton key={key} className="surface" label={'Loading ' + label} />
            ),
          )}
        </section>
      )}
      <section className="surface dashboard-panel" aria-label="Attribute directory">
        <div className="panel-heading">
          <div>
            <h2>Attribute directory</h2>
            <p>Search definitions and manage catalog behavior.</p>
          </div>
        </div>
        <div className="table-toolbar attribute-filters">
          <SearchInput
            aria-label="Search attributes"
            placeholder="Search name, code, or slug…"
            value={filter.search}
            maxLength={120}
            onChange={(event) => update({ search: event.target.value }, true)}
          />
          <div className="table-filters">
            <FilterDropdown
              aria-label="Filter attribute group"
              value={filter.group}
              onChange={(event) => update({ group: event.target.value }, true)}
            >
              <option value="">All groups</option>
              <option value=":none">Ungrouped</option>
              {groups.data?.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter input type"
              value={filter.type}
              onChange={(event) => update({ type: event.target.value }, true)}
            >
              <option value="">All input types</option>
              {inputTypes.map((type) => (
                <option key={type} value={type}>
                  {inputLabels[type]}
                </option>
              ))}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter attribute status"
              value={filter.status}
              onChange={(event) =>
                update({ status: event.target.value as AttributeFilters['status'] }, true)
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </FilterDropdown>
            {(
              [
                ['variant', 'Variant eligibility'],
                ['filterable', 'Filterable status'],
              ] as const
            ).map(([key, label]) => (
              <FilterDropdown
                aria-label={'Filter ' + label.toLowerCase()}
                key={key}
                value={filter[key]}
                onChange={(event) => update({ [key]: event.target.value }, true)}
              >
                <option value="all">{label}</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </FilterDropdown>
            ))}
            <FilterDropdown
              aria-label="Filter attribute category"
              value={filter.category}
              onChange={(event) => update({ category: event.target.value }, true)}
            >
              <option value="">All categories</option>
              {categories.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.path.map(({ name }) => name).join(' / ')}
                </option>
              ))}
            </FilterDropdown>
          </div>
        </div>
        {groups.isError && (
          <ErrorState message={groups.error.message} onRetry={() => void groups.refetch()} />
        )}
        {categories.isError && (
          <ErrorState
            message={categories.error.message}
            onRetry={() => void categories.refetch()}
          />
        )}
        {selected.size > 0 && (
          <div className="attribute-bulk">
            <strong>{selected.size} selected</strong>
            {attributeActions.map((item) => (
              <Button permission="catalog.attributes.update"
                key={item}
                variant={item === 'delete' ? 'destructive' : 'outline'}
                size="sm"
                onClick={() => setPending({ ids: [...selected], action: item })}
              >
                {attributeActionLabels[item]}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
          </div>
        )}
        {list.isPending ? (
          <LoadingSkeleton label="Loading attributes" />
        ) : list.isError ? (
          <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
        ) : list.data.items.length ? (
          <>
            <div className="table-scroll" role="region" aria-label="Attributes table" tabIndex={0}>
              <table className="data-table attributes-table">
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        ref={all}
                        type="checkbox"
                        aria-label="Select all attributes on this page"
                        checked={count === ids.length}
                        onChange={(event) => choose(ids, event.target.checked)}
                      />
                    </th>
                    {columns.map(([key, label]) => {
                      const active = key === filter.sort,
                        Icon = active
                          ? filter.direction === 'asc'
                            ? ArrowUp
                            : ArrowDown
                          : ArrowDownUp;
                      return (
                        <th
                          scope="col"
                          key={key}
                          aria-sort={
                            active
                              ? filter.direction === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            className="column-sort"
                            onClick={() =>
                              update({
                                sort: key,
                                direction: active && filter.direction === 'asc' ? 'desc' : 'asc',
                                page: 1,
                              })
                            }
                          >
                            {label}
                            <Icon />
                          </button>
                        </th>
                      );
                    })}
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={'Select ' + item.name}
                          checked={selected.has(item.id)}
                          onChange={(event) => choose([item.id], event.target.checked)}
                        />
                      </td>
                      <td>
                        <Link className="attribute-link" to={attributesPath + '/' + item.id}>
                          {item.name}
                        </Link>
                      </td>
                      <td>{item.code}</td>
                      <td>{item.groupName || '—'}</td>
                      <td>{inputLabels[item.inputType]}</td>
                      <td>{item.valuesCount}</td>
                      <td title={item.categories.map(({ name }) => name).join(', ')}>
                        {item.categoryCount}
                      </td>
                      <td>{yes(item.required)}</td>
                      <td>{yes(item.filterable)}</td>
                      <td>{yes(item.variant)}</td>
                      <td>
                        <StatusBadge status={item.active ? 'Active' : 'Inactive'} />
                      </td>
                      <td>{formatDate(item.updatedAt)}</td>
                      <td>
                        <AttributeActions
                          item={item}
                          action={(operation) => setPending({ ids: [item.id], action: operation })}
                          duplicate={() =>
                            duplicate.mutate(item.id, {
                              onSuccess: (record) =>
                                void navigate(attributesPath + '/' + record.id + '/edit'),
                            })
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AttributePagination
              {...list.data}
              onPage={(page) => update({ page })}
              onSize={(pageSize) => update({ pageSize, page: 1 })}
            />
          </>
        ) : (
          <EmptyState
            title="No attributes found"
            description="Adjust filters or create an attribute."
          />
        )}
      </section>
      {pending && (
        <ConfirmAction
          title={
            attributeActionLabels[pending.action] +
            ' ' +
            pending.ids.length +
            (pending.ids.length === 1 ? ' attribute?' : ' attributes?')
          }
          description={
            pending.action === 'delete'
              ? 'Category and product dependencies block deletion of the entire selection.'
              : 'Apply this change to all selected attributes.'
          }
          pending={action.isPending}
          error={action.error?.message}
          onClose={() => {
            action.reset();
            setPending(null);
          }}
          onConfirm={() =>
            action.mutate(pending, {
              onSuccess: () => {
                action.reset();
                setPending(null);
                setSelected(new Set());
              },
            })
          }
        />
      )}
    </AttributePage>
  );
}
