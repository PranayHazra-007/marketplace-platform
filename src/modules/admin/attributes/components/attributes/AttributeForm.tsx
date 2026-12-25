import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { makeSlug } from '@/lib/slug';
import { ApiError } from '@/services/api/client';
import { attributesPath, inputLabels, inputTypes } from '../../constants';
import { useAttributeMutation } from '../../hooks/use-attributes';
import { attributeInputSchema } from '../../schemas';
import { attributeService } from '../../services/attributes';
import type {
  AttributeDetails,
  AttributeInput,
  Group,
  InputType,
  ProductFieldValue,
} from '../../types';
import { dataType, defaultConfig, fieldDefault, isVariantType } from '../../utils/domain';
import { AttributePage, Field, Section, UnsavedWarning } from '../Common';
import { DynamicField } from './DynamicField';

const defaults: AttributeInput = {
  name: '',
  code: '',
  slug: '',
  description: '',
  groupId: null,
  inputType: 'text',
  config: defaultConfig('text'),
  help: '',
  required: false,
  filterable: false,
  searchable: false,
  comparable: false,
  variant: false,
  specifications: true,
  order: 0,
  active: true,
};
const booleanFields = [
  ['filterable', 'Use in product filters'],
  ['searchable', 'Use in product search'],
  ['comparable', 'Use in product comparison'],
  ['specifications', 'Display in product specifications'],
  ['variant', 'Eligible for variant generation'],
] as const;

export function AttributeForm({
  details,
  groups,
}: {
  details?: AttributeDetails;
  groups: Group[];
}) {
  const attr = details?.attribute;
  const navigate = useNavigate();
  const committed = useRef(false);
  const manualSlug = useRef(Boolean(attr));
  const form = useForm<AttributeInput>({
    resolver: zodResolver(attributeInputSchema),
    defaultValues: attr ?? defaults,
  });
  const { register, setValue, setError, watch, handleSubmit, formState, getFieldState } = form;
  const [preview, setPreview] = useState<ProductFieldValue>();
  const [error, setFormError] = useState('');
  const draft = watch();
  const config = draft.config;
  const options =
    draft.inputType === attr?.inputType
      ? (details?.values.filter((item) => item.active) ?? [])
      : [];
  const mutation = useAttributeMutation(
    (values: AttributeInput) => attributeService.save(values, attr?.id),
    attr ? 'Attribute updated' : 'Attribute created',
  );
  const cancel = attr ? attributesPath + '/' + attr.id : attributesPath;

  function submit(values: AttributeInput) {
    setFormError('');
    mutation.mutate(values, {
      onSuccess: (record) => {
        committed.current = true;
        void navigate(attributesPath + '/' + record.id, { replace: true });
      },
      onError: (failure) => {
        if (failure instanceof ApiError && failure.field)
          setError(failure.field as FieldPath<AttributeInput>, {
            type: 'server',
            message: failure.message,
          });
        else setFormError(failure.message);
      },
    });
  }
  const message = (field: FieldPath<AttributeInput>) =>
    getFieldState(field, formState).error?.message;
  const props = (field: FieldPath<AttributeInput>) => ({
    id: field,
    'aria-invalid': Boolean(message(field)),
    'aria-describedby': message(field) ? field + '-error' : undefined,
  });
  const field = (
    key: FieldPath<AttributeInput>,
    label: string,
    type: 'text' | 'number' | 'date' = 'text',
    step?: number | 'any',
  ) => (
    <Field id={key} label={label} error={message(key)}>
      <input
        {...props(key)}
        type={type}
        step={step}
        {...register(key, {
          setValueAs: (value: string) =>
            type === 'number'
              ? value === ''
                ? undefined
                : Number(value)
              : type === 'date'
                ? value || undefined
                : value,
        })}
      />
    </Field>
  );

  return (
    <AttributePage
      title={attr ? 'Edit attribute' : 'Create attribute'}
      description={
        attr
          ? 'Update the definition of ' + attr.name + '.'
          : 'Define a field for product specifications and category mappings.'
      }
    >
      <form noValidate onSubmit={handleSubmit(submit)} className="attribute-stack">
        <fieldset disabled={mutation.isPending} className="attribute-stack">
          <Section title="General information">
            <div className="attribute-fields">
              <Field id="name" label="Attribute name" error={message('name')}>
                <input
                  {...props('name')}
                  required
                  maxLength={100}
                  {...register('name', {
                    onChange: (event) => {
                      if (!manualSlug.current)
                        setValue(
                          'slug',
                          makeSlug(String(event.target.value)).slice(0, 120).replace(/-$/, ''),
                          { shouldDirty: true, shouldValidate: true },
                        );
                    },
                  })}
                />
              </Field>
              {field('code', 'Attribute code')}
              <Field id="slug" label="Attribute slug" error={message('slug')}>
                <input
                  {...props('slug')}
                  spellCheck={false}
                  {...register('slug', {
                    onChange: () => {
                      manualSlug.current = true;
                    },
                  })}
                />
              </Field>
              <Field id="groupId" label="Attribute group" error={message('groupId')}>
                <FilterDropdown
                  {...props('groupId')}
                  value={draft.groupId ?? ''}
                  onChange={(event) =>
                    setValue('groupId', event.target.value || null, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                >
                  <option value="">Ungrouped</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {g.active ? '' : ' (inactive)'}
                    </option>
                  ))}
                </FilterDropdown>
              </Field>
              <Field id="description" label="Description" error={message('description')} wide>
                <textarea {...props('description')} rows={3} {...register('description')} />
              </Field>
            </div>
          </Section>
          <Section title="Input configuration">
            <div className="attribute-fields">
              <Field id="inputType" label="Input type" error={message('inputType')}>
                <FilterDropdown
                  {...props('inputType')}
                  value={draft.inputType}
                  onChange={(event) => {
                    const type = event.target.value as InputType;
                    setPreview(undefined);
                    setValue('inputType', type, { shouldDirty: true });
                    setValue('config', defaultConfig(type), { shouldDirty: true });
                    setValue('variant', false, { shouldDirty: true, shouldValidate: true });
                  }}
                >
                  {inputTypes.map((type) => (
                    <option key={type} value={type}>
                      {inputLabels[type]}
                    </option>
                  ))}
                </FilterDropdown>
              </Field>
              <Field id="dataType" label="Data type">
                <input id="dataType" readOnly value={dataType(draft.inputType)} />
              </Field>
              {'placeholder' in config && field('config.placeholder', 'Placeholder')}
              {config.kind === 'number' && field('config.unit', 'Unit of measurement')}
              {config.kind === 'text' && field('config.default', 'Default value')}
              {config.kind === 'number' &&
                field(
                  'config.default',
                  'Default value',
                  'number',
                  draft.inputType === 'number' ? 1 : 'any',
                )}
              {config.kind === 'date' && field('config.default', 'Default date', 'date')}
              {config.kind === 'boolean' && (
                <Field id="config.default" label="Default value" error={message('config.default')}>
                  <FilterDropdown
                    {...props('config.default')}
                    value={config.default === undefined ? '' : String(config.default)}
                    onChange={(event) =>
                      setValue(
                        'config.default',
                        event.target.value === '' ? undefined : event.target.value === 'true',
                        { shouldDirty: true, shouldValidate: true },
                      )
                    }
                  >
                    <option value="">No default</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </FilterDropdown>
                </Field>
              )}
              {config.kind === 'choice' && (
                <p className="muted">
                  Manage selectable options and defaults from{' '}
                  {attr ? (
                    <Link
                      className="attribute-link"
                      to={attributesPath + '/' + attr.id + '/values'}
                    >
                      Manage values
                    </Link>
                  ) : (
                    'the values page after saving'
                  )}
                  .
                </p>
              )}
              {field('help', 'Help text')}
            </div>
          </Section>
          <Section title="Validation configuration">
            <div className="attribute-fields">
              <label className="attribute-check">
                <input type="checkbox" {...register('required')} /> Required by default
              </label>
              {config.kind === 'text' && (
                <>
                  {field('config.minLength', 'Minimum length', 'number', 1)}
                  {field('config.maxLength', 'Maximum length', 'number', 1)}
                </>
              )}
              {config.kind === 'number' && (
                <>
                  {field('config.min', 'Minimum value', 'number', 'any')}
                  {field('config.max', 'Maximum value', 'number', 'any')}
                  {draft.inputType !== 'number' &&
                    field('config.precision', 'Decimal precision', 'number', 1)}
                </>
              )}
              {config.kind === 'date' && (
                <>
                  {field('config.min', 'Earliest date', 'date')}
                  {field('config.max', 'Latest date', 'date')}
                </>
              )}
            </div>
          </Section>
          <Section title="Storefront behavior">
            <div className="attribute-fields">
              {booleanFields.map(([key, label]) => (
                <div className="attribute-stack" key={key}>
                  <label className="attribute-check">
                    <input
                      type="checkbox"
                      {...register(key)}
                      disabled={
                        key === 'variant' &&
                        (!isVariantType(draft.inputType) || !options.length) &&
                        !draft.variant
                      }
                    />
                    {label}
                  </label>
                  {key === 'variant' && (!isVariantType(draft.inputType) || !options.length) && (
                    <small className="muted">
                      Requires a selectable input with at least one active value.
                    </small>
                  )}
                  {message(key) && (
                    <p className="form-error" role="alert">
                      {message(key)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Section>
          <Section title="Display settings">
            <div className="attribute-fields">
              {field('order', 'Display order', 'number', 1)}
              <label className="attribute-check">
                <input type="checkbox" {...register('active')} /> Active
              </label>
            </div>
          </Section>
          <Section title="Live field preview">
            <DynamicField
              attribute={{ ...draft, name: draft.name || 'Product field' }}
              values={options}
              value={preview ?? fieldDefault(draft, options)}
              onChange={setPreview}
              required={draft.required}
            />
            <Button size="sm" variant="outline" onClick={() => setPreview(undefined)}>
              Reset preview
            </Button>
          </Section>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="attribute-actions">
          <Button asChild variant="outline">
            <Link to={cancel}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            <Save />
            {mutation.isPending ? 'Saving…' : attr ? 'Save changes' : 'Save attribute'}
          </Button>
        </div>
      </form>
      <UnsavedWarning
        dirty={formState.isDirty}
        pending={mutation.isPending}
        committed={committed}
      />
    </AttributePage>
  );
}
