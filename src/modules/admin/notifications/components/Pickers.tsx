import { X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '../../customers/shared/UI';
import { channels, operators, recipientTypes, segmentFields, variableDefs } from '../constants';
import { useRecipients } from '../hooks/use-notifications';
import type { AudienceCondition, NotificationChannel, RecipientType } from '../types';
import { ChannelIcon } from './ui';

/** Search and pick people of one type. Chosen people stay as removable chips. */
export function RecipientPicker({
  type,
  value,
  onChange,
  names,
  remember,
}: {
  type: RecipientType;
  value: string[];
  onChange: (ids: string[]) => void;
  names: Record<string, string>;
  remember: (id: string, name: string) => void;
}) {
  const [term, setTerm] = useState('');
  const q = useRecipients(type, term);
  return (
    <div className="grid gap-2">
      <label>
        Search {type.toLowerCase()} recipients
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Name, email or ID"
        />
      </label>
      <div className="cu-line" aria-label="Chosen recipients">
        {value.map((id) => (
          <span key={id} className="status-badge tone-blue">
            {names[id] ?? id}
            <button
              type="button"
              aria-label={'Remove ' + (names[id] ?? id)}
              onClick={() => onChange(value.filter((x) => x !== id))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {!value.length && <small>Nobody chosen yet.</small>}
      </div>
      <ul
        className="grid gap-1"
        aria-label="Search results"
        style={{ maxHeight: 180, overflow: 'auto' }}
      >
        {q.data
          ?.filter((h) => !value.includes(h.id))
          .map((h) => (
            <li key={h.id}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  remember(h.id, h.name);
                  onChange([...value, h.id]);
                }}
              >
                Add {h.name} <small>{h.hint}</small>
              </Button>
            </li>
          ))}
        {q.data && !q.data.length && <li>No match.</li>}
      </ul>
    </div>
  );
}
export function ChannelPicker({
  value,
  onChange,
  enabled,
}: {
  value: NotificationChannel[];
  onChange: (v: NotificationChannel[]) => void;
  enabled: Record<NotificationChannel, boolean>;
}) {
  return (
    <fieldset className="cu-line" style={{ border: 0, padding: 0 }}>
      <legend>Channels</legend>
      {channels.map((c) => (
        <label key={c} className="cu-check">
          <input
            type="checkbox"
            checked={value.includes(c)}
            disabled={!enabled[c]}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, c] : value.filter((x) => x !== c))
            }
          />
          <ChannelIcon channel={c} /> {c}
          {!enabled[c] && <small> (off in settings)</small>}
        </label>
      ))}
    </fieldset>
  );
}
/** Rows of field, operator and value. The fields depend on the recipient type or on the event. */
export function ConditionsEditor({
  value,
  onChange,
  fields,
}: {
  value: AudienceCondition[];
  onChange: (v: AudienceCondition[]) => void;
  fields: { key: string; label: string; options?: string[] }[];
}) {
  const set = (i: number, patch: Partial<AudienceCondition>) =>
    onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="grid gap-2">
      {value.map((c, i) => {
        const def = fields.find((f) => f.key === c.field);
        return (
          <div key={i} className="cu-line">
            <label>
              Field
              <select
                value={c.field}
                onChange={(e) => set(i, { field: e.target.value, value: '' })}
              >
                {fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Operator
              <select
                value={c.op}
                onChange={(e) => set(i, { op: e.target.value as AudienceCondition['op'] })}
              >
                {operators.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            {def?.options ? (
              <Select
                title="Value"
                empty=""
                value={c.value}
                options={def.options}
                set={(v) => set(i, { value: v })}
              />
            ) : (
              <label>
                Value
                <input value={c.value} onChange={(e) => set(i, { value: e.target.value })} />
              </label>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              Remove
            </Button>
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!fields.length}
          onClick={() => onChange([...value, { field: fields[0].key, op: '=', value: '' }])}
        >
          Add condition
        </Button>
      </div>
    </div>
  );
}
export const customerFields = segmentFields.Customer;
export const fieldsOf = (t: RecipientType) =>
  segmentFields[t].map(({ key, label, options }) => ({ key, label, options }));
export const recipientTypeOptions = recipientTypes;
/** The placeholders that the context can fill. A click inserts one into the field being edited. */
export function VariablePalette({
  keys,
  onInsert,
}: {
  keys: string[];
  onInsert: (key: string) => void;
}) {
  const list = variableDefs.filter((v) => keys.includes(v.key));
  return (
    <div className="grid gap-1" aria-label="Available variables">
      <strong>Variables</strong>
      <div className="cu-line">
        {list.map((v) => (
          <Button
            key={v.key}
            type="button"
            size="sm"
            variant="outline"
            title={v.label + ' · e.g. ' + v.sample}
            onClick={() => onInsert(v.key)}
          >
            {'{{' + v.key + '}}'}
          </Button>
        ))}
      </div>
      <small>Never put a password, token or other secret in a message.</small>
    </div>
  );
}
