import { useEditor } from '../shared/use-editor';
import { useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSave, useConfig } from '../shared/service';
import { Panel, Page, Table, Wait, Go, Fields, Select, Facts } from '../shared/UI';
import {
  categorical,
  metrics,
  operators,
  isDate,
  label,
  statuses,
  checks,
  type Segment,
} from '../shared/domain';
import type { Config } from '../shared/contracts';
const initial: Segment = {
  id: '',
  name: '',
  description: '',
  rules: [{ field: 'completed', op: '>=', value: '2' }],
  join: 'AND',
  active: true,
  createdAt: '',
  updatedAt: '',
  evaluated: '',
  createdBy: '',
};
export default function Segments() {
  const location = useLocation(),
    { id } = useParams(),
    q = useConfig(),
    save = useSave();
  if (!q.data) return <Wait query={q} />;
  if (!id)
    return (
      <Page
        title="Customer segments"
        description="Membership updates from saved customer and purchase data."
        actions={<Go to="segments/create">Create segment</Go>}
      >
        <Table
          resource="customer-segments"
          filters={{
            active: [
              { id: 'true', name: 'Active' },
              { id: 'false', name: 'Inactive' },
            ],
          }}
          to={(r) => 'segments/' + r.id}
          actions={(r) => ({
            Edit: 'segments/' + r.id + '/edit',
            Delete: () => {
              if (confirm('Delete segment?')) save.mutate({ action: 'deleteSegment', id: r.id });
            },
          })}
        />
      </Page>
    );
  const current = id === 'create' ? initial : q.data.segments.find((x) => x.id === id);
  return current ? (
    <Builder key={location.pathname} record={current} config={q.data} />
  ) : (
    <Page title="Segment not found">
      <Go to="segments">Back</Go>
    </Page>
  );
}
function Builder({ record, config }: { record: Segment; config: Config }) {
  const editing = useLocation().pathname.endsWith('/edit') || !record.id,
    [data, set] = useState(record),
    [preview, show] = useState<Segment>(),
    editor = useEditor(record !== data),
    save = useSave();
  const options: Record<string, readonly (string | { id: string; name: string })[]> = {
    groups: config.groups,
    tier: config.tiers,
    status: statuses,
    emailCheck: checks,
    phoneCheck: checks,
  };
  if (!editing)
    return (
      <Page
        title={record.name}
        actions={
          <>
            <Go to="segments">Segments</Go>
            <Go to={'segments/' + record.id + '/edit'}>Edit</Go>
            <Button
              disabled={save.isPending}
              onClick={() => save.mutate({ action: 'segment', data: record })}
            >
              Refresh evaluation
            </Button>
          </>
        }
      >
        <Panel>
          <Facts
            data={{
              description: record.description,
              conditions: record.rules
                .map((r) => label(r.field) + ' ' + r.op + ' ' + r.value)
                .join(' ' + record.join + ' '),
              lastEvaluation: record.evaluated,
              active: record.active,
            }}
          />
        </Panel>
        <Table
          resource="customers"
          stats={false}
          fixed={{ segment: record.id }}
          to={(r) => 'list/' + r.id}
        />
      </Page>
    );
  return (
    <Page
      title={record.id ? 'Edit segment' : 'Create segment'}
      actions={<Go to="segments">Cancel</Go>}
    >
      {editor.warning}
      <Panel>
        <Fields
          data={data}
          set={set}
          keys={['name', 'description', 'active', 'join']}
          choices={{ join: ['AND', 'OR'] }}
        />
      </Panel>
      <Panel title="Match conditions">
        <p>
          Money uses INR. Return rate is a percentage. Unknown values do not match. Days since
          purchase uses registration for known non-buyers.
        </p>
        {data.rules.map((r, i) => {
          const patch = (changes: Partial<typeof r>) =>
            set({ ...data, rules: data.rules.map((x, j) => (j === i ? { ...x, ...changes } : x)) });
          return (
            <div className="cu-line" key={i}>
              <Select
                title="Metric"
                empty=""
                options={metrics.map((id) => ({ id, name: label(id) }))}
                value={r.field}
                set={(field) => patch({ field: field as typeof r.field, value: '', op: '=' })}
              />
              <Select
                title="Operator"
                options={categorical(r.field) ? ['=', '!='] : operators}
                empty=""
                value={r.op}
                set={(op) => patch({ op: op as typeof r.op })}
              />
              {options[r.field] ? (
                <Select
                  title="Value"
                  empty="Choose"
                  value={r.value}
                  options={options[r.field]}
                  set={(value) => patch({ value })}
                />
              ) : (
                <label>
                  Value
                  <input
                    type={isDate(r.field) ? 'date' : categorical(r.field) ? 'text' : 'number'}
                    value={r.value}
                    onChange={(e) => patch({ value: e.target.value })}
                  />
                </label>
              )}
              <Button
                variant="ghost"
                disabled={data.rules.length === 1}
                onClick={() => set({ ...data, rules: data.rules.filter((_, j) => i !== j) })}
              >
                Remove
              </Button>
            </div>
          );
        })}
        <div className="cu-line">
          <Button
            variant="outline"
            onClick={() => set({ ...data, rules: [...data.rules, ...initial.rules] })}
          >
            Add condition
          </Button>
          <Button variant="outline" onClick={() => show(data)}>
            Preview matches
          </Button>
          <Button
            disabled={editor.pending}
            onClick={() => editor.submit({ action: 'segment', data }, 'segments/')}
          >
            Save segment
          </Button>
        </div>
      </Panel>
      {preview === data && (
        <Table
          resource="customers"
          stats={false}
          preview={{ ...data, name: data.name || 'Preview' }}
          to={(r) => 'list/' + r.id}
        />
      )}
    </Page>
  );
}
