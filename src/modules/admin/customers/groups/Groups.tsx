import { useEditor } from '../shared/use-editor';
import { useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useConfig, useSave } from '../shared/service';
import { Go, Fields, Facts, Page, Panel, Table, Wait } from '../shared/UI';
import { root, type Group } from '../shared/domain';
const blank: Group = {
  id: '',
  name: '',
  code: '',
  description: '',
  color: '#4658d4',
  active: true,
  order: 0,
  membership: 'Manual',
  discount: '',
  coupon: '',
  shipping: '',
  multiplier: 1,
  priority: 'Standard',
  createdAt: '',
  updatedAt: '',
};
export default function Groups() {
  const location = useLocation(),
    q = useConfig(),
    { id } = useParams(),
    nav = useNavigate(),
    save = useSave();
  if (!q.data) return <Wait query={q} />;
  const groups = q.data.groups,
    g = groups.find((x) => x.id === id);
  if (!id)
    return (
      <Page
        title="Customer groups"
        description="Manage manual membership and benefit references."
        actions={<Go to="groups/create">Create group</Go>}
      >
        <Table
          resource="customer-groups"
          filters={{
            active: [
              { id: 'true', name: 'Active' },
              { id: 'false', name: 'Inactive' },
            ],
          }}
          to={(r) => 'groups/' + r.id}
          actions={(r) => {
            const group = groups.find((x) => x.id === r.id);
            if (!group) return {};
            return {
              Edit: 'groups/' + r.id + '/edit',
              [group.active ? 'Deactivate' : 'Activate']: () =>
                save.mutate({ action: 'group', data: { ...group, active: !group.active } }),
              Delete: () => {
                if (confirm('Delete unused group?'))
                  save.mutate({ action: 'deleteGroup', id: r.id });
              },
            };
          }}
        />
      </Page>
    );
  if (id !== 'create' && !g)
    return (
      <Page title="Group not found">
        <Go to="groups">Back</Go>
      </Page>
    );
  return (
    <GroupPage
      key={id + String(location.pathname.endsWith('/edit'))}
      initial={g ?? blank}
      back={() => nav(root + 'groups')}
    />
  );
}
function GroupPage({ initial: g, back }: { initial: Group; back: () => void }) {
  const [data, set] = useState(g),
    editor = useEditor(data !== g),
    save = useSave(),
    [assign, toggle] = useState(false);
  const editing = useLocation().pathname.endsWith('/edit') || !g.id;
  if (editing)
    return (
      <Page
        title={g.id ? 'Edit group' : 'Create group'}
        actions={
          <Button variant="outline" onClick={back}>
            Cancel
          </Button>
        }
      >
        {editor.warning}
        <Panel title="Group details">
          <Fields
            data={data}
            set={set}
            keys={['name', 'code', 'description', 'color', 'membership', 'order', 'active']}
          />
        </Panel>
        <Panel title="Benefit references">
          <Fields
            data={data}
            set={set}
            keys={['discount', 'coupon', 'shipping', 'priority', 'multiplier']}
          />
        </Panel>
        <Button permission="customers.update"
          disabled={editor.pending}
          onClick={() => editor.submit({ action: 'group', data }, 'groups/')}
        >
          Save group
        </Button>
      </Page>
    );
  function members(ids: string[], clear: () => void, operation: 'Assign' | 'Remove') {
    if (confirm(operation + ' ' + ids.length + ' members?'))
      save.mutate({ action: 'bulk', ids, operation, value: g.id }, { onSuccess: clear });
  }
  return (
    <Page
      title={g.name}
      actions={
        <>
          <Go to="groups">Groups</Go>
          <Go to={'groups/' + g.id + '/edit'}>Edit</Go>
        </>
      }
    >
      <Panel>
        <Facts data={g} />
      </Panel>
      <div className="cu-line">
        <h2>{assign ? 'Select customers to add' : 'Group members'}</h2>
        {g.active && (
          <Button permission="customers.update" onClick={() => toggle(!assign)}>
            {assign ? 'Back to members' : 'Assign customers'}
          </Button>
        )}
      </div>
      <Table
        key={String(assign)}
        resource="customers"
        stats={false}
        fixed={assign ? { excludeGroup: g.id } : { group: g.id }}
        to={(r) => 'list/' + r.id}
        bulk={(ids, clear) => (
          <Button permission="customers.update"
            disabled={save.isPending}
            onClick={() => members(ids, clear, assign ? 'Assign' : 'Remove')}
          >
            {assign ? 'Assign' : 'Remove'}
          </Button>
        )}
        actions={(r) => ({
          [assign ? 'Assign' : 'Remove']: () =>
            members([r.id], () => {}, assign ? 'Assign' : 'Remove'),
        })}
      />
    </Page>
  );
}
