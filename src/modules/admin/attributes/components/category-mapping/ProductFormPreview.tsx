import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/States';
import { fieldDefault, validateProductField } from '../../utils/domain';
import type { EffectiveAttribute, ProductFieldValue } from '../../types';
import { DynamicField } from '../attributes/DynamicField';
import { Section } from '../Common';

export function ProductFormPreview({
  items,
  groupIds,
}: {
  items: EffectiveAttribute[];
  groupIds: string[];
}) {
  const [values, setValues] = useState<Record<string, ProductFieldValue>>({});
  const [validated, setValidated] = useState(false);
  const grouped = new Map<string, { name: string; order: number; items: EffectiveAttribute[] }>();
  for (const item of items) {
    const group = item.group?.active ? item.group : null;
    const id = group?.id ?? 'unassigned';
    const index = groupIds.indexOf(id);
    const bucket = grouped.get(id) ?? {
      name: group?.name ?? 'Other specifications',
      order: index >= 0 ? index : groupIds.length + (group?.order ?? 9999),
      items: [],
    };
    bucket.items.push(item);
    grouped.set(id, bucket);
  }
  const valueFor = (item: EffectiveAttribute) =>
    values[item.attribute.id] ?? fieldDefault(item.attribute, item.values);
  const errorFor = (item: EffectiveAttribute) =>
    validateProductField(item.attribute, valueFor(item), item.flags.required, item.values);
  return (
    <Section title="Product form preview">
      {!items.length ? (
        <EmptyState
          title="No applicable attributes"
          description="Assign attributes to this category to preview product fields."
        />
      ) : (
        <form
          className="attribute-stack"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setValidated(true);
          }}
        >
          {[...grouped.entries()]
            .sort((a, b) => a[1].order - b[1].order)
            .map(([id, group]) => (
              <details className="attribute-preview-group" key={id} open>
                <summary>{group.name}</summary>
                <div className="attribute-fields">
                  {group.items.map((item) => (
                    <div key={item.attribute.id}>
                      {item.inherited && <p className="muted">Inherited from {item.source.name}</p>}
                      <DynamicField
                        attribute={item.attribute}
                        values={item.values}
                        value={valueFor(item)}
                        required={item.flags.required}
                        error={validated ? errorFor(item) : undefined}
                        onChange={(value) =>
                          setValues((old) => ({ ...old, [item.attribute.id]: value }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </details>
            ))}
          <div className="attribute-inline">
            <Button type="submit">Validate preview</Button>
            <Button
              variant="outline"
              onClick={() => {
                setValues({});
                setValidated(false);
              }}
            >
              Reset preview
            </Button>
            {validated && !items.some(errorFor) && (
              <p role="status">All preview fields are valid.</p>
            )}
          </div>
        </form>
      )}
    </Section>
  );
}
