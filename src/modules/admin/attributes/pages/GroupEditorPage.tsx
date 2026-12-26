import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Save, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/services/api/client';
import { AttributePage, Field, Section, UnsavedWarning } from '../components/Common';
import { attributesPath } from '../constants';
import { allAttributeQuery, attributeQueries, useAttributeMutation } from '../hooks/use-attributes';
import { groupInputSchema } from '../schemas';
import { attributeService } from '../services/attributes';
import type { Attribute, Group, GroupInput } from '../types';

export default function GroupEditorPage() {
  const { id } = useParams(),
    groups = useQuery(attributeQueries.groups()),
    attributes = useQuery(allAttributeQuery());
  if (groups.isError || attributes.isError) {
    const failed = groups.isError ? groups : attributes;
    return (
      <AttributePage title="Group editor">
        <ErrorState
          message={failed.error?.message ?? 'Unable to load groups.'}
          onRetry={() => void failed.refetch()}
        />
      </AttributePage>
    );
  }
  if (!groups.data || !attributes.data) return <LoadingSkeleton label="Loading group editor" />;
  const group = groups.data.find((entry) => entry.id === id);
  if (id && !group)
    return (
      <AttributePage title="Group editor">
        <ErrorState
          message="This group could not be found."
          onRetry={() => void groups.refetch()}
        />
      </AttributePage>
    );
  return <GroupForm key={id ?? 'new-group'} group={group} attributes={attributes.data} />;
}

function GroupForm({ group, attributes }: { group?: Group; attributes: Attribute[] }) {
  const navigate = useNavigate(),
    committed = useRef(false);
  const initial = group?.attributes.map(({ id }) => id) ?? [];
  const [ids, setIds] = useState(initial);
  const [term, setTerm] = useState('');
  const [error, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<GroupInput>({
    resolver: zodResolver(groupInputSchema),
    defaultValues: group ?? { name: '', code: '', description: '', active: true, order: 0 },
  });
  const mutation = useAttributeMutation(
    (input: GroupInput) => attributeService.saveGroup(input, group?.id, ids),
    'Attribute group saved',
  );
  const byId = new Map(attributes.map((item) => [item.id, item]));
  const options = attributes.filter(
    (item) =>
      !ids.includes(item.id) &&
      [item.name, item.code].some((value) =>
        value.toLowerCase().includes(term.trim().toLowerCase()),
      ),
  );
  function move(index: number, offset: number) {
    setIds((old) => {
      const next = old.slice();
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
  }
  return (
    <AttributePage
      title={group ? 'Edit attribute group' : 'Create attribute group'}
      description="Assign fields and choose their display order."
    >
      <form
        className="attribute-stack"
        noValidate
        onSubmit={handleSubmit((values) => {
          setFormError('');
          mutation.mutate(values, {
            onSuccess: () => {
              committed.current = true;
              void navigate(attributesPath + '/groups', { replace: true });
            },
            onError: (failure) => {
              if (failure instanceof ApiError && failure.field && failure.field in values)
                setError(failure.field as keyof GroupInput, { message: failure.message });
              else setFormError(failure.message);
            },
          });
        })}
      >
        <fieldset className="attribute-stack" disabled={mutation.isPending}>
          <Section title="Group information">
            <div className="attribute-fields">
              <Field id="group-name" label="Group name" error={errors.name?.message}>
                <input id="group-name" {...register('name')} />
              </Field>
              <Field id="group-code" label="Group code" error={errors.code?.message}>
                <input id="group-code" {...register('code')} />
              </Field>
              <Field
                id="group-description"
                label="Description"
                error={errors.description?.message}
                wide
              >
                <textarea id="group-description" rows={3} {...register('description')} />
              </Field>
              <Field id="group-order" label="Display order" error={errors.order?.message}>
                <input
                  id="group-order"
                  type="number"
                  min={0}
                  {...register('order', { valueAsNumber: true })}
                />
              </Field>
              <label className="attribute-check">
                <input type="checkbox" {...register('active')} /> Active
              </label>
            </div>
          </Section>
          <Section title="Assign and reorder attributes">
            <p className="muted">
              Assigning a field moves it from its previous group. Removing a field leaves it
              ungrouped.
            </p>
            <SearchInput
              aria-label="Find attributes to assign"
              placeholder="Filter available attributes…"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
            <label className="form-field">
              Add attribute
              <select
                aria-label="Add attribute"
                value=""
                onChange={(event) => setIds((old) => [...old, event.target.value])}
              >
                <option value="" disabled>
                  {options.length ? 'Select an attribute' : 'No available attributes'}
                </option>
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.groupName ? ' · ' + item.groupName : ''}
                  </option>
                ))}
              </select>
            </label>
            <ol className="attribute-record-list">
              {ids.map((id, index) => (
                <li key={id}>
                  <strong>{byId.get(id)?.name ?? id}</strong>
                  <span className="muted">Position {index + 1}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={index === 0}
                    aria-label={'Move ' + byId.get(id)?.name + ' up'}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={index === ids.length - 1}
                    aria-label={'Move ' + byId.get(id)?.name + ' down'}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={'Remove ' + byId.get(id)?.name}
                    onClick={() => setIds((old) => old.filter((item) => item !== id))}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>
          </Section>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="attribute-actions">
          <Button asChild variant="outline">
            <Link to={attributesPath + '/groups'}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            <Save />
            {mutation.isPending ? 'Saving…' : 'Save group'}
          </Button>
        </div>
      </form>
      <UnsavedWarning
        dirty={isDirty || ids.join('|') !== initial.join('|')}
        pending={mutation.isPending}
        committed={committed}
      />
    </AttributePage>
  );
}
