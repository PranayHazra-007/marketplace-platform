import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';
import { makeSlug } from '@/lib/slug';
import { AttributePage, ConfirmAction, Field, Section } from '../components/Common';
import { attributesPath, inputLabels } from '../constants';
import { attributeQueries, useAttributeMutation } from '../hooks/use-attributes';
import { valueInputSchema } from '../schemas';
import { attributeService } from '../services/attributes';
import type { AttributeValue, ValueInput } from '../types';
import { isChoice } from '../utils/domain';

const blank: ValueInput = {
  label: '',
  code: '',
  hex: '',
  image: null,
  order: 0,
  active: true,
  default: false,
};
const inputFor = ({
  label,
  code,
  hex,
  image,
  order,
  active,
  default: preferred,
}: AttributeValue): ValueInput => ({ label, code, hex, image, order, active, default: preferred });

export default function ValuesPage() {
  const id = useParams().id ?? '';
  const detail = useQuery(attributeQueries.detail(id));
  const query = useQuery(attributeQueries.values(id));
  const [term, setTerm] = useState('');
  const [editor, setEditor] = useState<{ value?: AttributeValue } | null>(null);
  const [bulk, setBulk] = useState(false);
  const [pending, setPending] = useState<{ value: AttributeValue; remove: boolean } | null>(null);
  const action = useAttributeMutation(
    async ({ value, remove }: { value: AttributeValue; remove: boolean }) =>
      remove
        ? attributeService.deleteValue(value.id)
        : attributeService.updateValue(value.id, {
            ...inputFor(value),
            active: !value.active,
            default: value.active ? false : value.default,
          }),
    'Attribute value updated',
  );
  const reorder = useAttributeMutation(
    (ids: string[]) => attributeService.reorderValues(id, ids),
    'Values reordered',
  );
  if (detail.isPending || query.isPending)
    return <LoadingSkeleton label="Loading attribute values" />;
  if (detail.isError || query.isError) {
    const failed = detail.isError ? detail : query;
    return (
      <AttributePage title="Attribute values">
        <ErrorState
          message={failed.error?.message ?? 'Unable to load values.'}
          onRetry={() => void failed.refetch()}
        />
      </AttributePage>
    );
  }
  const attribute = detail.data.attribute,
    items = query.data;
  const allowed = isChoice(attribute.inputType),
    color = attribute.inputType === 'color';
  const shown = items.filter(({ label, code }) =>
    [label, code].some((value) => value.toLowerCase().includes(term.trim().toLowerCase())),
  );
  function move(id: string, offset: number) {
    const ids = items.map((item) => item.id),
      index = ids.indexOf(id);
    [ids[index], ids[index + offset]] = [ids[index + offset], ids[index]];
    reorder.mutate(ids);
  }
  return (
    <AttributePage
      title={attribute.name + ' values'}
      description={inputLabels[attribute.inputType] + ' · ' + attribute.code}
      actions={
        <>
          <Button asChild variant="outline">
            <Link to={attributesPath + '/' + id}>Attribute details</Link>
          </Button>
          {allowed && (
            <>
              <Button permission="catalog.attributes.update" variant="outline" onClick={() => setBulk(true)}>
                Bulk add values
              </Button>
              <Button permission="catalog.attributes.update" onClick={() => setEditor({})}>
                <Plus /> Add value
              </Button>
            </>
          )}
        </>
      }
    >
      <Section title="Predefined values">
        {!allowed ? (
          <EmptyState
            title="This input type has no predefined values"
            description="Selectable inputs support a managed list of options."
          />
        ) : (
          <>
            <SearchInput
              aria-label="Search attribute values"
              placeholder="Search label or code…"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
            {!shown.length ? (
              <EmptyState
                title="No attribute values found"
                description="Add a value or adjust your search."
              />
            ) : (
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Attribute values table"
              >
                <table className="data-table attribute-values-table">
                  <thead>
                    <tr>
                      {['Label', 'Code', 'Order', 'Default', 'Status', 'Actions'].map((label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((value) => {
                      const index = items.findIndex((item) => item.id === value.id);
                      return (
                        <tr key={value.id}>
                          <td>
                            <span className="attribute-inline">
                              {color && (
                                <span
                                  className="attribute-swatch"
                                  style={{ backgroundColor: value.hex || undefined }}
                                >
                                  {value.image && <img src={value.image} alt="" />}
                                </span>
                              )}
                              <strong>{value.label}</strong>
                            </span>
                          </td>
                          <td>{value.code}</td>
                          <td>{value.order}</td>
                          <td>{value.default ? 'Yes' : '—'}</td>
                          <td>
                            <StatusBadge status={value.active ? 'Active' : 'Inactive'} />
                          </td>
                          <td>
                            <div className="attribute-inline">
                              <Button permission="catalog.attributes.update"
                                size="sm"
                                variant="outline"
                                aria-label={'Edit ' + value.label}
                                onClick={() => setEditor({ value })}
                              >
                                Edit
                              </Button>
                              <Button permission="catalog.attributes.update"
                                size="sm"
                                variant="ghost"
                                aria-label={
                                  (value.active ? 'Deactivate ' : 'Activate ') + value.label
                                }
                                onClick={() => setPending({ value, remove: false })}
                              >
                                {value.active ? 'Deactivate' : 'Activate'}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={index === 0 || reorder.isPending}
                                aria-label={'Move ' + value.label + ' up'}
                                onClick={() => move(value.id, -1)}
                              >
                                <ArrowUp />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={index === items.length - 1 || reorder.isPending}
                                aria-label={'Move ' + value.label + ' down'}
                                onClick={() => move(value.id, 1)}
                              >
                                <ArrowDown />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={'Delete ' + value.label}
                                onClick={() => setPending({ value, remove: true })}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Section>
      {editor && (
        <ValueEditor
          attributeId={id}
          color={color}
          value={editor.value}
          onClose={() => setEditor(null)}
          order={(items.at(-1)?.order ?? -10) + 10}
        />
      )}
      {bulk && (
        <BulkValues
          id={id}
          color={color}
          order={(items.at(-1)?.order ?? -10) + 10}
          onClose={() => setBulk(false)}
        />
      )}
      {pending && (
        <ConfirmAction
          title={
            (pending.remove ? 'Delete' : pending.value.active ? 'Deactivate' : 'Activate') +
            ' ' +
            pending.value.label +
            '?'
          }
          description={pending.remove ? 'Referenced values cannot be deleted.' : undefined}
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
              },
            })
          }
        />
      )}
    </AttributePage>
  );
}

function ValueEditor({
  attributeId,
  color,
  value,
  order,
  onClose,
}: {
  attributeId: string;
  color: boolean;
  value?: AttributeValue;
  order: number;
  onClose: () => void;
}) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ValueInput>({
    resolver: zodResolver(valueInputSchema),
    defaultValues: value ? inputFor(value) : { ...blank, order },
  });
  const [upload, setUpload] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const mutation = useAttributeMutation(
    (input: ValueInput) =>
      value
        ? attributeService.updateValue(value.id, input)
        : attributeService.addValue(attributeId, input).then((items) => items[0]),
    'Attribute value saved',
  );
  const image = watch('image'),
    hex = watch('hex');
  return (
    <DialogPanel
      title={value ? 'Edit value' : 'Add value'}
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending && !upload) onClose();
      }}
    >
      <form
        className="attribute-dialog-form"
        onSubmit={handleSubmit((input) => mutation.mutate(input, { onSuccess: onClose }))}
        noValidate
      >
        <Field id="value-label" label="Value label" error={errors.label?.message}>
          <input id="value-label" {...register('label')} />
        </Field>
        <Field id="value-code" label="Value code" error={errors.code?.message}>
          <input id="value-code" {...register('code')} />
        </Field>
        {color && (
          <>
            <Field id="value-hex" label="Color hex code" error={errors.hex?.message}>
              <div className="attribute-inline">
                <input id="value-hex" placeholder="#334455" {...register('hex')} />
                <input
                  type="color"
                  aria-label="Choose color"
                  value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#000000'}
                  onChange={(event) =>
                    setValue('hex', event.target.value, { shouldValidate: true })
                  }
                />
              </div>
            </Field>
            <Field id="value-image" label="Swatch image">
              <input
                id="value-image"
                type="file"
                aria-label="Swatch image file"
                accept={imageUploadTypes.join(',')}
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  setUpload(true);
                  setUploadError('');
                  try {
                    setValue('image', await prepareImageUpload(file, 240));
                  } catch (failure) {
                    setUploadError(
                      failure instanceof Error ? failure.message : 'Image could not be prepared.',
                    );
                  } finally {
                    setUpload(false);
                  }
                }}
              />
              {uploadError && <small role="alert">{uploadError}</small>}
            </Field>
            {image && (
              <div className="attribute-inline">
                <span className="attribute-swatch">
                  <img src={image} alt="Swatch preview" />
                </span>
                <Button permission="catalog.attributes.update" variant="outline" size="sm" onClick={() => setValue('image', null)}>
                  Remove image
                </Button>
              </div>
            )}
          </>
        )}
        <Field id="value-order" label="Display order" error={errors.order?.message}>
          <input
            id="value-order"
            type="number"
            min={0}
            {...register('order', { valueAsNumber: true })}
          />
        </Field>
        <label className="attribute-check">
          <input type="checkbox" {...register('active')} /> Active
        </label>
        <label className="attribute-check">
          <input type="checkbox" {...register('default')} /> Default value
        </label>
        {mutation.error && (
          <p className="form-error" role="alert">
            {mutation.error.message}
          </p>
        )}
        <div className="attribute-actions">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending || upload}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending || upload}>
            {upload ? 'Preparing image…' : mutation.isPending ? 'Saving…' : 'Save value'}
          </Button>
        </div>
      </form>
    </DialogPanel>
  );
}

function BulkValues({
  id,
  color,
  order,
  onClose,
}: {
  id: string;
  color: boolean;
  order: number;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const mutation = useAttributeMutation(
    (items: ValueInput[]) => attributeService.addValues(id, items),
    'Attribute values added',
  );
  function submit() {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const parsed = lines.map((line, index) => {
      const [name, suppliedCode, hex] = line.split('|').map((part) => part.trim());
      return {
        ...blank,
        label: name,
        code: suppliedCode || makeSlug(name).toUpperCase(),
        hex: color ? (hex ?? '') : '',
        order: order + index * 10,
      };
    });
    if (!parsed.length) {
      toast.error('Enter at least one value.');
      return;
    }
    mutation.mutate(parsed, { onSuccess: onClose });
  }
  return (
    <DialogPanel
      title="Bulk add values"
      description={
        color
          ? 'Enter one label | code | #hex per line.'
          : 'Enter one label per line. Use label | code to provide a custom code.'
      }
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <div className="attribute-dialog-form">
        <Field id="bulk-values" label="Values">
          <textarea
            id="bulk-values"
            rows={6}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        {mutation.error && (
          <p className="form-error" role="alert">
            {mutation.error.message}
          </p>
        )}
        <div className="attribute-actions">
          <Button variant="outline" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button permission="catalog.attributes.update" disabled={mutation.isPending} onClick={submit}>
            Add values
          </Button>
        </div>
      </div>
    </DialogPanel>
  );
}
