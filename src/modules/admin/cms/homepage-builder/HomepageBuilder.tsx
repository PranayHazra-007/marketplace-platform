import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { UnsavedWarning } from '../../attributes/components/Common';
import { DeviceBar } from '../shared/components/Preview';
import { Issues, Workflow } from '../shared/components/Workflow';
import { Versions } from '../shared/components/Versions';
import { asks } from '../shared/asks';
import { useCmsAsk } from '../shared/hooks/use-ask';
import { makeSection, sectionDef, sectionDefs } from '../shared/renderers/registry';
import { useCmsConfig, useEntry, useSend } from '../shared/services/cms-service';
import {
  homepageSchema,
  root,
  type Config,
  type Device,
  type EntryDetail,
  type Homepage,
  type Section,
} from '../shared/types/domain';
import { HomepagePreviewFrame } from './HomepagePreviewFrame';
import { SectionForm } from './SectionForm';

const groups = ['Banners', 'Catalogue', 'Promotions', 'Content', 'Layout'] as const;
const newId = () => 'sec-' + Math.random().toString(36).slice(2, 8);
type Panels = 'Sections' | 'Preview' | 'Settings';
/** True from 1024 px. Below it the three panels become one at a time, chosen by the buttons. */
function useWide() {
  const q = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
  const [wide, set] = useState(q);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const on = () => set(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}
/** JSON with sorted keys, so two copies of the same data compare equal whatever order the server wrote them in. */
const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );
const column = (visible: boolean) =>
  ({
    display: visible ? 'grid' : 'none',
    gap: 16,
    gridTemplateColumns: 'minmax(0, 1fr)',
    minWidth: 0,
  }) as const;

export default function HomepageBuilder() {
  const config = useCmsConfig();
  const entry = useEntry('homepage', '');
  if (!config.data) return <Wait query={config} />;
  if (!entry.data) return <Wait query={entry} />;
  return <Builder config={config.data} detail={entry.data as EntryDetail<'homepage'>} />;
}
function Builder({ config, detail }: { config: Config; detail: EntryDetail<'homepage'> }) {
  const saved = (detail.entry.draft as Homepage).sections;
  const [sections, setSections] = useState<Section[]>(saved);
  const ref = useRef(sections);
  const past = useRef<Section[][]>([]);
  const future = useRef<Section[][]>([]);
  const lastPush = useRef(0);
  const [rev, setRev] = useState(0);
  const [selected, select] = useState(saved[0]?.id ?? '');
  const [device, setDevice] = useState<Device>('Desktop');
  const [mode, setMode] = useState<'draft' | 'published'>('draft');
  const [local, setLocal] = useState('');
  const [shell, setShell] = useState(true);
  const [panel, setPanel] = useState<Panels>('Preview');
  const [drag, setDrag] = useState('');
  const wide = useWide();
  const [note, setNote] = useState('');
  const committed = useRef(false);
  const send = useSend();
  const { ask, dialog } = useCmsAsk();
  const at = local
    ? new Date(local).toISOString()
    : new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  const dirty = stable(sections) !== stable(saved);
  const parsed = useMemo(() => homepageSchema.safeParse({ sections }), [sections]);
  const apply = useCallback((next: Section[], structural = true) => {
    // Typing is grouped: a pause of one second starts a new undo step.
    const now = Date.now();
    if (structural || now - lastPush.current > 1000) {
      past.current.push(ref.current);
      future.current = [];
    }
    lastPush.current = now;
    ref.current = next;
    setSections(next);
  }, []);
  const jump = (next: Section[]) => {
    ref.current = next;
    setSections(next);
    setRev((n) => n + 1);
  };
  const undo = () => {
    const p = past.current.pop();
    if (p) {
      future.current.push(ref.current);
      jump(p);
    }
  };
  const redo = () => {
    const f = future.current.pop();
    if (f) {
      past.current.push(ref.current);
      jump(f);
    }
  };
  const edit = useCallback(
    (s: Section) =>
      apply(
        ref.current.map((x) => (x.id === s.id ? s : x)),
        false,
      ),
    [apply],
  );
  const add = (type: Section['type']) => {
    if (sections.length >= config.settings.maxSections)
      return setNote(
        'A homepage can have ' +
          config.settings.maxSections +
          ' sections. Change this in CMS settings.',
      );
    setNote('');
    const s = makeSection(type, newId());
    const at2 = sections.findIndex((x) => x.id === selected);
    const next =
      at2 < 0 ? [...sections, s] : [...sections.slice(0, at2 + 1), s, ...sections.slice(at2 + 1)];
    apply(next);
    select(s.id);
    setPanel('Settings');
  };
  const move = (i: number, d: number) => {
    const n = sections.slice();
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x);
    apply(n);
  };
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    const n = sections.filter((x) => x.id !== drag);
    n.splice(
      n.findIndex((x) => x.id === target),
      0,
      sections.find((x) => x.id === drag)!,
    );
    apply(n);
    setDrag('');
  };
  const current = sections.find((s) => s.id === selected);
  const save = () =>
    send.mutate(
      {
        action: 'save',
        kind: 'homepage',
        id: 'homepage',
        data: { sections },
        revision: detail.entry.revision,
        notes: 'Saved from the homepage builder',
      },
      {
        onSuccess: () => {
          committed.current = true;
        },
      },
    );
  return (
    <Page
      title="Homepage builder"
      description="Arrange the sections of the storefront homepage. The draft is separate from the published homepage."
      actions={
        <>
          <Button variant="outline" asChild>
            <Link to={root + 'homepage/preview'}>Preview</Link>
          </Button>
        </>
      }
    >
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <Panel>
        <div className="cu-line" role="toolbar" aria-label="Builder toolbar">
          <DeviceBar device={device} set={setDevice} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!past.current.length}
            onClick={undo}
          >
            <Undo2 /> Undo
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!future.current.length}
            onClick={redo}
          >
            <Redo2 /> Redo
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!dirty || !parsed.success || send.isPending}
            onClick={save}
          >
            <Save /> {send.isPending ? 'Saving…' : 'Save draft'}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              dirty || !parsed.success || detail.entry.latest === detail.entry.publishedVersion
            }
            title={dirty ? 'Save the draft first. Unsaved changes are never published.' : undefined}
            onClick={() => ask(asks.publish('homepage', 'homepage'))}
          >
            Publish
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!dirty}
            onClick={() => {
              if (window.confirm('Discard the unsaved changes?')) {
                past.current = [];
                future.current = [];
                jump(saved);
                select(saved[0]?.id ?? '');
              }
            }}
          >
            <RotateCcw /> Reset unsaved changes
          </Button>
          <span>
            {badge(detail.entry.status)} Draft v{detail.entry.latest}
            {detail.entry.publishedVersion !== null
              ? ' · live v' + detail.entry.publishedVersion
              : ' · not published'}
            {dirty ? ' · unsaved changes' : ''}
          </span>
        </div>
        {!parsed.success && (
          <ul role="alert">
            {parsed.error.issues.slice(0, 4).map((i) => (
              <li key={i.path.join('.') + i.message}>
                {i.path.join('.')}: {i.message}
              </li>
            ))}
          </ul>
        )}
        {note && <p role="alert">{note}</p>}
        {send.error && <p role="alert">{send.error.message}</p>}
      </Panel>
      {!wide && (
        <div className="cu-line" role="tablist" aria-label="Builder panels">
          {(['Sections', 'Preview', 'Settings'] as const).map((p) => (
            <Button
              key={p}
              type="button"
              role="tab"
              aria-selected={panel === p}
              size="sm"
              variant={panel === p ? 'default' : 'outline'}
              onClick={() => setPanel(p)}
            >
              {p}
            </Button>
          ))}
        </div>
      )}
      <div
        style={{
          display: 'grid',
          gap: 16,
          alignItems: 'start',
          gridTemplateColumns: wide ? '280px minmax(0, 1fr) 340px' : 'minmax(0, 1fr)',
        }}
      >
        <div style={column(wide || panel === 'Sections')} aria-label="Sections">
          <Panel title="Section library">
            {groups.map((g) => (
              <div key={g} className="grid gap-1">
                <strong style={{ fontSize: 12 }}>{g}</strong>
                {sectionDefs
                  .filter((d) => d.group === g)
                  .map((d) => (
                    <Button
                      key={d.type}
                      type="button"
                      size="sm"
                      variant="outline"
                      title={d.help}
                      onClick={() => add(d.type)}
                    >
                      <Plus /> {d.label}
                    </Button>
                  ))}
              </div>
            ))}
          </Panel>
          <Panel title={'Homepage sections (' + sections.length + ')'}>
            <ol className="grid gap-1" aria-label="Homepage sections in order">
              {sections.map((s, i) => (
                <li
                  key={s.id}
                  draggable
                  onDragStart={() => setDrag(s.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => drop(s.id)}
                  style={{
                    border: '1px solid ' + (selected === s.id ? 'var(--primary)' : 'var(--border)'),
                    borderRadius: 8,
                    padding: 6,
                    opacity: s.enabled ? 1 : 0.55,
                  }}
                >
                  <div className="cu-line">
                    <GripVertical size={14} aria-hidden="true" />
                    <button
                      type="button"
                      className="cu-link"
                      onClick={() => {
                        select(s.id);
                        setPanel('Settings');
                      }}
                      aria-current={selected === s.id}
                    >
                      {i + 1}. {s.name}
                    </button>
                  </div>
                  <small>
                    {sectionDef(s.type).label}
                    {!s.enabled ? ' · disabled' : ''}
                  </small>
                  <div className="cu-line">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={'Move ' + s.name + ' up'}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={'Move ' + s.name + ' down'}
                      disabled={i === sections.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={(s.enabled ? 'Disable ' : 'Enable ') + s.name}
                      onClick={() => {
                        apply(
                          sections.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)),
                        );
                        setRev((n) => n + 1);
                      }}
                    >
                      {s.enabled ? <Eye /> : <EyeOff />}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={'Duplicate ' + s.name}
                      onClick={() => {
                        const c = {
                          ...JSON.parse(JSON.stringify(s)),
                          id: newId(),
                          name: s.name + ' (copy)',
                        } as Section;
                        apply([...sections.slice(0, i + 1), c, ...sections.slice(i + 1)]);
                        select(c.id);
                      }}
                    >
                      <Copy />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={'Remove ' + s.name}
                      onClick={() => {
                        if (window.confirm('Remove "' + s.name + '" from the homepage draft?')) {
                          apply(sections.filter((x) => x.id !== s.id));
                          if (selected === s.id) select('');
                        }
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            {!sections.length && <p>No section yet. Add one from the library.</p>}
            <p>Drag a row to reorder it, or use the arrow buttons.</p>
          </Panel>
        </div>
        <div style={column(wide || panel === 'Preview')} aria-label="Storefront preview">
          <Panel>
            <div className="cu-line">
              <label>
                Show
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'draft' | 'published')}
                >
                  <option value="draft">Draft{dirty ? ' (with unsaved changes)' : ''}</option>
                  <option value="published">Published</option>
                </select>
              </label>
              <label>
                Preview date and time
                <input
                  type="datetime-local"
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                />
              </label>
              <label className="cu-check">
                <input
                  type="checkbox"
                  checked={shell}
                  onChange={(e) => setShell(e.target.checked)}
                />{' '}
                Header and footer
              </label>
            </div>
            <p>
              Sections that are disabled, outside their dates or hidden on this device are dimmed
              and labelled in the draft preview. Customers never see them.
            </p>
          </Panel>
          <HomepagePreviewFrame
            sections={sections}
            mode={mode}
            at={at}
            device={device}
            shell={shell}
          />
        </div>
        <div style={column(wide || panel === 'Settings')} aria-label="Section settings">
          {current ? (
            <SectionForm
              key={current.id + ':' + rev}
              section={current}
              config={config}
              onChange={edit}
            />
          ) : (
            <Panel title="Section settings">
              <p>Select a section to edit it.</p>
            </Panel>
          )}
        </div>
      </div>
      <Issues v={detail.validation} />
      <Workflow detail={detail} kind="homepage" />
      <Versions detail={detail} />
      {dialog}
    </Page>
  );
}
