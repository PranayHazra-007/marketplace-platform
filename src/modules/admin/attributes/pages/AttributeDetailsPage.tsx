import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { formatDate } from '@/utils/format';
import { AttributePage, ConfirmAction, Section } from '../components/Common';
import { attributeQueries, useAttributeMutation } from '../hooks/use-attributes';
import { attributeActionLabels, attributesPath, inputLabels } from '../constants';
import { attributeService } from '../services/attributes';
import type { AttributeAction } from '../types';
import { dataType, isChoice } from '../utils/domain';

export default function AttributeDetailsPage() {
  const id = useParams().id ?? '',
    navigate = useNavigate(),
    { hash } = useLocation();
  const query = useQuery(attributeQueries.detail(id));
  const [action, setAction] = useState<AttributeAction | null>(null);
  const change = useAttributeMutation(
    (action: AttributeAction) => attributeService.action([id], action),
    'Attribute updated',
  );
  const duplicate = useAttributeMutation(attributeService.duplicate, 'Attribute duplicated');
  useEffect(() => {
    if (hash === '#category-associations' && query.data)
      document.getElementById('category-associations')?.scrollIntoView();
  }, [hash, query.data]);
  if (query.isPending) return <LoadingSkeleton label="Loading attribute details" />;
  if (query.isError)
    return (
      <AttributePage title="Attribute details">
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      </AttributePage>
    );
  const { attribute: a, values, mappings } = query.data;
  const config = Object.entries(a.config).filter(([key, value]) => key !== 'kind' && value !== '');
  return (
    <AttributePage
      title={a.name}
      description={a.code + ' · ' + a.slug}
      actions={
        <>
          <Button asChild variant="outline">
            <Link to={attributesPath}>All attributes</Link>
          </Button>
          {isChoice(a.inputType) && (
            <Button asChild variant="outline">
              <Link to={attributesPath + '/' + id + '/values'}>Manage values</Link>
            </Button>
          )}
          <Button asChild>
            <Link to={attributesPath + '/' + id + '/edit'}>Edit attribute</Link>
          </Button>
        </>
      }
    >
      <Section title="Attribute information">
        <div className="attribute-inline">
          <StatusBadge status={a.active ? 'Active' : 'Inactive'} />
          {a.variant && <StatusBadge status="Variant eligible" />}
        </div>
        <p>{a.description || 'No description provided.'}</p>
        <dl className="attribute-data">
          {[
            ['Group', a.groupName || 'Ungrouped'],
            ['Input type', inputLabels[a.inputType]],
            ['Data type', dataType(a.inputType)],
            ['Help text', a.help || '—'],
            ['Display order', a.order],
            ['Product usage', a.productCount],
            ['Created', formatDate(a.createdAt)],
            ['Updated', formatDate(a.updatedAt)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="attribute-inline">
          <Button permission="catalog.attributes.update" variant="outline" onClick={() => setAction(a.active ? 'deactivate' : 'activate')}>
            {a.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button permission="catalog.attributes.create"
            variant="outline"
            disabled={duplicate.isPending}
            onClick={() =>
              duplicate.mutate(id, {
                onSuccess: (record) => void navigate(attributesPath + '/' + record.id + '/edit'),
              })
            }
          >
            Duplicate
          </Button>
          <Button permission="catalog.attributes.delete" variant="destructive" onClick={() => setAction('delete')}>
            Delete attribute
          </Button>
        </div>
      </Section>
      <div className="attribute-detail-grid">
        <Section title="Input and validation">
          <dl className="attribute-data">
            <div>
              <dt>Required default</dt>
              <dd>{a.required ? 'Yes' : 'No'}</dd>
            </div>
            {config.map(([key, value]) => (
              <div key={key}>
                <dt>
                  {(
                    {
                      min: 'Minimum value',
                      max: 'Maximum value',
                      minLength: 'Minimum length',
                      maxLength: 'Maximum length',
                      precision: 'Decimal precision',
                      default: 'Default value',
                      unit: 'Unit of measurement',
                      placeholder: 'Placeholder',
                    } as Record<string, string>
                  )[key] ?? key}
                </dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section title="Storefront behavior">
          <dl className="attribute-data">
            {[
              ['Filterable', a.filterable],
              ['Searchable', a.searchable],
              ['Comparable', a.comparable],
              ['Product specifications', a.specifications],
              ['Variant eligibility', a.variant],
            ].map(([key, value]) => (
              <div key={String(key)}>
                <dt>{key}</dt>
                <dd>{value ? 'Yes' : 'No'}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
      <Section title={'Attribute values (' + values.length + ')'}>
        {values.length ? (
          <ul className="attribute-record-list">
            {values.map((value) => (
              <li key={value.id}>
                {value.hex && (
                  <span
                    aria-hidden="true"
                    className="attribute-swatch"
                    style={{ backgroundColor: value.hex }}
                  />
                )}
                <strong>{value.label}</strong>
                <span className="muted">
                  {value.code}
                  {value.default ? ' · Default' : ''}
                </span>
                <StatusBadge status={value.active ? 'Active' : 'Inactive'} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No predefined values.</p>
        )}
      </Section>
      <div id="category-associations">
        <Section title="Category associations">
          <p className="muted">
            Direct mappings can be inherited by descendants. Category mapping shows the effective
            rules and local overrides.
          </p>
          {a.categories.length ? (
            <ul className="attribute-record-list">
              {a.categories.map((category) => (
                <li key={category.id}>
                  <Link
                    className="attribute-link"
                    to={attributesPath + '/category-mapping/' + category.id}
                  >
                    {category.name}
                  </Link>
                  <span className="muted">Direct assignment</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No direct category assignments.</p>
          )}
          {mappings.some((item) => item.excluded) && (
            <p className="muted">
              {mappings.filter((item) => item.excluded).length} local inheritance exclusions.
            </p>
          )}
          <Button variant="outline" asChild>
            <Link to={attributesPath + '/category-mapping'}>Manage category mapping</Link>
          </Button>
        </Section>
      </div>
      {action && (
        <ConfirmAction
          title={attributeActionLabels[action] + ' ' + a.name + '?'}
          description={
            action === 'delete'
              ? 'Mapped attributes and attributes used by products cannot be deleted.'
              : undefined
          }
          error={change.error?.message}
          pending={change.isPending}
          onClose={() => {
            change.reset();
            setAction(null);
          }}
          onConfirm={() =>
            change.mutate(action, {
              onSuccess: () => {
                setAction(null);
                if (action === 'delete') void navigate(attributesPath, { replace: true });
              },
            })
          }
        />
      )}
    </AttributePage>
  );
}
