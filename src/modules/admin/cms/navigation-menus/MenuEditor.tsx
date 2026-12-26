import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Indent,
  Outdent,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Panel } from '../../customers/shared/UI';
import { Check, DeviceChecks, Num, Sel, Text } from '../shared/components/fields';
import { DestinationField, describe } from '../shared/components/Destination';
import { EntryEditor } from '../shared/components/EntryEditor';
import { MediaField } from '../shared/components/MediaPicker';
import { OrderedPicker } from '../shared/components/OrderedPicker';
import {
  depthOf,
  menuLocations,
  type Config,
  type Menu,
  type MenuItem,
} from '../shared/types/domain';

const blank = (): Menu => ({
  name: '',
  location: 'Primary Header Menu',
  megaColumns: 4,
  items: [],
});
const newItem = (parentId: string, order: number): MenuItem => ({
  id: 'item-' + Math.random().toString(36).slice(2, 8),
  parentId,
  label: 'New item',
  destination: { type: 'None', ref: '' },
  icon: '',
  badge: '',
  order,
  visible: true,
  devices: ['Desktop', 'Tablet', 'Mobile'],
  newTab: false,
  categoryIds: [],
});
const sibling = (items: MenuItem[], parentId: string) =>
  items.filter((i) => i.parentId === parentId).sort((a, b) => a.order - b.order);
const descendants = (items: MenuItem[], id: string): Set<string> => {
  const out = new Set<string>([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const i of items)
      if (!out.has(i.id) && out.has(i.parentId)) {
        out.add(i.id);
        grew = true;
      }
  }
  return out;
};
function Tree({ config }: { config: Config }) {
  const { watch, setValue } = useFormContext();
  const items = (watch('items') ?? []) as MenuItem[];
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [selected, select] = useState('');
  const [drag, setDrag] = useState('');
  const [note, setNote] = useState('');
  const max = config.settings.menuDepth;
  const put = (next: MenuItem[]) => {
    // Order numbers are rewritten per parent, so the stored order always matches what is shown.
    const fixed = next.map((i) => ({
      ...i,
      order: sibling(next, i.parentId).findIndex((x) => x.id === i.id) + 1,
    }));
    setValue('items', fixed, { shouldDirty: true, shouldValidate: true });
  };
  const place = (id: string, parentId: string, before?: string) => {
    if (descendants(items, id).has(parentId))
      return setNote('A menu item cannot be moved inside itself.');
    const moved = items.find((i) => i.id === id)!;
    const rest = items.filter((i) => i.id !== id);
    const probe = [...rest, { ...moved, parentId }];
    const deepest = Math.max(
      ...[...descendants(items, id)].map((d) =>
        depthOf(
          probe.map((x) => (x.id === id ? { ...x, parentId } : x)),
          d,
        ),
      ),
    );
    if (deepest > max)
      return setNote('Menus can be ' + max + ' levels deep. Change this in CMS settings.');
    setNote('');
    const sibs = sibling(rest, parentId);
    const at = before ? sibs.findIndex((s) => s.id === before) : sibs.length;
    const order = [
      ...sibs.slice(0, at < 0 ? sibs.length : at),
      moved,
      ...sibs.slice(at < 0 ? sibs.length : at),
    ];
    put([
      ...rest.filter((i) => i.parentId !== parentId),
      ...order.map((x) => (x.id === id ? { ...x, parentId } : x)),
    ]);
  };
  const move = (id: string, d: number) => {
    const it = items.find((i) => i.id === id)!;
    const sibs = sibling(items, it.parentId);
    const at = sibs.findIndex((s) => s.id === id) + d;
    if (at < 0 || at >= sibs.length) return;
    place(id, it.parentId, d < 0 ? sibs[at].id : sibs[at + 1]?.id);
  };
  const indent = (id: string) => {
    const it = items.find((i) => i.id === id)!;
    const sibs = sibling(items, it.parentId);
    const prev = sibs[sibs.findIndex((s) => s.id === id) - 1];
    if (prev) place(id, prev.id);
  };
  const outdent = (id: string) => {
    const it = items.find((i) => i.id === id)!;
    const parent = items.find((i) => i.id === it.parentId);
    if (parent)
      place(
        id,
        parent.parentId,
        sibling(items, parent.parentId).find((s) => s.order > parent.order)?.id,
      );
  };
  const remove = (id: string) => {
    const gone = descendants(items, id);
    put(items.filter((i) => !gone.has(i.id)));
    if (gone.has(selected)) select('');
  };
  const add = (parentId: string) => {
    const n = newItem(parentId, sibling(items, parentId).length + 1);
    put([...items, n]);
    select(n.id);
    if (parentId) setOpen({ ...open, [parentId]: true });
  };
  const row = (it: MenuItem, depth: number): React.ReactNode => {
    const kids = sibling(items, it.id);
    const index = items.indexOf(it);
    const expanded = open[it.id] ?? true;
    return (
      <li key={it.id}>
        <div
          draggable
          onDragStart={() => setDrag(it.id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (drag && drag !== it.id) place(drag, it.parentId, it.id);
            setDrag('');
          }}
          style={{
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            flexWrap: 'wrap',
            padding: '6px 8px',
            marginLeft: depth * 22,
            border: '1px solid ' + (selected === it.id ? 'var(--primary)' : 'var(--border)'),
            borderRadius: 8,
            marginBottom: 4,
            opacity: it.visible ? 1 : 0.6,
          }}
        >
          {kids.length > 0 ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-expanded={expanded}
              aria-label={(expanded ? 'Collapse ' : 'Expand ') + it.label}
              onClick={() => setOpen({ ...open, [it.id]: !expanded })}
            >
              {expanded ? <ChevronDown /> : <ChevronRight />}
            </Button>
          ) : (
            <span style={{ width: 32 }} />
          )}
          <button type="button" className="cu-link" onClick={() => select(it.id)}>
            {it.label}
          </button>
          <small>{describe(it.destination, config).text}</small>
          <span className="cu-line" style={{ marginLeft: 'auto' }}>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Move ' + it.label + ' up'}
              onClick={() => move(it.id, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Move ' + it.label + ' down'}
              onClick={() => move(it.id, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Make ' + it.label + ' a child of the item above'}
              onClick={() => indent(it.id)}
            >
              <Indent />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Move ' + it.label + ' up one level'}
              onClick={() => outdent(it.id)}
            >
              <Outdent />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Add a child to ' + it.label}
              onClick={() => add(it.id)}
            >
              <Plus />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={'Remove ' + it.label}
              onClick={() => remove(it.id)}
            >
              <Trash2 />
            </Button>
          </span>
        </div>
        {selected === it.id && (
          <div style={{ marginLeft: depth * 22, marginBottom: 8 }} className="grid gap-2">
            <div className="cu-fields">
              <Text name={'items.' + index + '.label'} label="Label" maxLength={60} />
              <Text name={'items.' + index + '.badge'} label="Badge (optional)" maxLength={16} />
              <Num name={'items.' + index + '.order'} label="Order among siblings" />
            </div>
            <DestinationField name={'items.' + index + '.destination'} />
            <div className="cu-line">
              <Check name={'items.' + index + '.visible'} label="Visible" />
              <Check name={'items.' + index + '.newTab'} label="Open in a new tab" />
            </div>
            <DeviceChecks name={'items.' + index + '.devices'} />
            <MediaField name={'items.' + index + '.icon'} label="Icon or image (optional)" />
            <OrderedPicker
              name={'items.' + index + '.categoryIds'}
              title="Categories shown in the mega menu"
              options={config.categories.map((c) => ({ id: c.id, name: c.name, detail: c.path }))}
            />
          </div>
        )}
        {expanded && kids.length > 0 && <ul>{kids.map((k) => row(k, depth + 1))}</ul>}
      </li>
    );
  };
  const roots = sibling(items, '');
  return (
    <Panel title="Menu items">
      <p>
        Drag an item onto another to place it before that item, or use the buttons. Depth is limited
        to {max} levels.
      </p>
      {note && <p role="alert">{note}</p>}
      <ul>{roots.map((r) => row(r, 0))}</ul>
      {!items.length && <p>This menu has no item yet.</p>}
      <div>
        <Button type="button" variant="outline" onClick={() => add('')}>
          <Plus /> Add item
        </Button>
      </div>
    </Panel>
  );
}
export default function MenuEditor() {
  return (
    <EntryEditor kind="menu" noun="menu" blank={blank}>
      {({ config }) => (
        <>
          <Panel title="Menu">
            <div className="cu-fields">
              <Text name="name" label="Menu name" maxLength={120} />
              <Sel name="location" label="Location" options={menuLocations} />
              <Num
                name="megaColumns"
                label="Mega menu columns"
                note="2 to 6, for the category mega menu."
              />
            </div>
          </Panel>
          <Tree config={config} />
        </>
      )}
    </EntryEditor>
  );
}
