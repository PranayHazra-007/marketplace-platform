import { ArrowDown, ArrowUp, Copy, Plus, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Panel } from '../../../customers/shared/UI';
import {
  blockNames,
  blockTypes,
  unsafeMarkup,
  type Block,
  type Config,
  type SimpleBlock,
} from '../types/domain';
import { sanitizeRich } from '../utils/rich';
import { Area, Check, Sel, Text } from './fields';
import { DestinationField } from './Destination';
import { MediaField, MediaPicker } from './MediaPicker';
import { Thumb } from './Thumb';

const id = () => 'blk-' + Math.random().toString(36).slice(2, 9);
export function makeBlock(type: (typeof blockTypes)[number]): Block {
  const b = { id: id() };
  switch (type) {
    case 'heading':
      return { ...b, type, level: 2, text: 'Heading' };
    case 'paragraph':
      return { ...b, type, text: '' };
    case 'rich':
      return { ...b, type, html: '<p>Write here.</p>' };
    case 'image':
      return { ...b, type, mediaId: '', alt: '', caption: '' };
    case 'gallery':
      return { ...b, type, mediaIds: [] };
    case 'video':
      return { ...b, type, mediaId: '', caption: '' };
    case 'button':
      return {
        ...b,
        type,
        label: 'Learn more',
        destination: { type: 'None', ref: '' },
        style: 'Primary',
      };
    case 'link':
      return { ...b, type, label: 'Read more', destination: { type: 'None', ref: '' } };
    case 'divider':
      return { ...b, type };
    case 'faq':
      return {
        ...b,
        type,
        items: [{ id: id(), question: 'Question', answer: 'Answer', category: '', enabled: true }],
      };
    case 'list':
      return { ...b, type, ordered: false, items: ['First item'] };
    case 'table':
      return { ...b, type, headers: ['Column 1', 'Column 2'], rows: [['', '']] };
    case 'columns':
      return { ...b, type, left: [], right: [] };
    case 'banner':
      return { ...b, type, bannerId: '' };
    case 'products':
      return { ...b, type, collectionId: '' };
    case 'categories':
      return { ...b, type, collectionId: '' };
  }
}

function Fields({ b, p, config }: { b: SimpleBlock; p: string; config: Config }) {
  const { control, watch, setValue } = useFormContext();
  const pick = (kind: string) =>
    config.entries
      .filter((e) => e.kind === kind && e.status !== 'Archived')
      .map((e) => ({ id: e.id, name: e.title, detail: e.status }));
  switch (b.type) {
    case 'heading':
      return (
        <div className="cu-fields">
          <Sel name={p + '.level'} label="Level" options={['2', '3', '4']} />
          <Text name={p + '.text'} label="Text" maxLength={200} />
        </div>
      );
    case 'paragraph':
      return <Area name={p + '.text'} label="Text" rows={3} maxLength={5000} />;
    case 'rich': {
      const html = (watch(p + '.html') as string) ?? '';
      return (
        <>
          <Area
            name={p + '.html'}
            label="Rich text (limited HTML)"
            rows={5}
            note="Allowed: p, br, strong, em, u, lists, h2 to h4, blockquote, code and links. Scripts, embeds and event handlers are refused."
          />
          {unsafeMarkup.test(html) && (
            <p role="alert">This markup is not allowed and will be refused when saving.</p>
          )}
          <details>
            <summary>Sanitised preview</summary>
            <div dangerouslySetInnerHTML={{ __html: sanitizeRich(html) }} />
          </details>
        </>
      );
    }
    case 'image':
      return (
        <div className="cu-fields">
          <MediaField name={p + '.mediaId'} label="Image" />
          <Text name={p + '.alt'} label="Alt text" maxLength={200} />
          <Text name={p + '.caption'} label="Caption" maxLength={200} />
        </div>
      );
    case 'gallery':
      return <Gallery name={p + '.mediaIds'} />;
    case 'video':
      return (
        <div className="cu-fields">
          <MediaField
            name={p + '.mediaId'}
            label="Video from the media library"
            types={['Video']}
          />
          <Text name={p + '.caption'} label="Caption" maxLength={200} />
        </div>
      );
    case 'button':
      return (
        <>
          <div className="cu-fields">
            <Text name={p + '.label'} label="Label" maxLength={40} />
            <Sel name={p + '.style'} label="Style" options={['Primary', 'Outline']} />
          </div>
          <DestinationField name={p + '.destination'} />
        </>
      );
    case 'link':
      return (
        <>
          <Text name={p + '.label'} label="Label" maxLength={80} />
          <DestinationField name={p + '.destination'} />
        </>
      );
    case 'divider':
      return <p>A horizontal line.</p>;
    case 'faq': {
      const items = (watch(p + '.items') ?? []) as { id: string }[];
      const put = (next: unknown[]) =>
        setValue(p + '.items', next, { shouldDirty: true, shouldValidate: true });
      return (
        <div className="grid gap-2">
          {items.map((it, i) => (
            <div
              key={it.id}
              style={{ borderBottom: '1px solid var(--border)', paddingBottom: 8 }}
              className="grid gap-2"
            >
              <Text
                name={p + '.items.' + i + '.question'}
                label={'Question ' + (i + 1)}
                maxLength={200}
              />
              <Area name={p + '.items.' + i + '.answer'} label="Answer" rows={2} maxLength={2000} />
              <div className="cu-line">
                <Check name={p + '.items.' + i + '.enabled'} label="Enabled" />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={i === 0}
                  onClick={() => {
                    const n = items.slice();
                    [n[i - 1], n[i]] = [n[i], n[i - 1]];
                    put(n);
                  }}
                >
                  Up
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={i === items.length - 1}
                  onClick={() => {
                    const n = items.slice();
                    [n[i + 1], n[i]] = [n[i], n[i + 1]];
                    put(n);
                  }}
                >
                  Down
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={'Remove question ' + (i + 1)}
                  onClick={() => put(items.filter((_, k) => k !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                put([...items, { id: id(), question: '', answer: '', category: '', enabled: true }])
              }
            >
              <Plus /> Add question
            </Button>
          </div>
        </div>
      );
    }
    case 'list':
      return (
        <>
          <Check name={p + '.ordered'} label="Numbered list" />
          <Controller
            control={control}
            name={p + '.items'}
            render={({ field }) => (
              <label>
                Items (one per line)
                <textarea
                  rows={4}
                  value={(field.value as string[]).join('\n')}
                  onChange={(e) => field.onChange(e.target.value.split('\n'))}
                />
              </label>
            )}
          />
        </>
      );
    case 'table':
      return (
        <>
          <Controller
            control={control}
            name={p + '.headers'}
            render={({ field }) => (
              <label>
                Column titles (separated by commas)
                <input
                  value={(field.value as string[]).join(', ')}
                  onChange={(e) => field.onChange(e.target.value.split(',').map((x) => x.trim()))}
                />
              </label>
            )}
          />
          <Controller
            control={control}
            name={p + '.rows'}
            render={({ field }) => (
              <label>
                Rows (one per line, cells separated by |)
                <textarea
                  rows={4}
                  value={(field.value as string[][]).map((r) => r.join(' | ')).join('\n')}
                  onChange={(e) =>
                    field.onChange(
                      e.target.value.split('\n').map((l) => l.split('|').map((c) => c.trim())),
                    )
                  }
                />
              </label>
            )}
          />
        </>
      );
    case 'banner':
      return (
        <Sel
          name={p + '.bannerId'}
          label="Banner"
          options={[{ id: '', name: 'Choose a banner' }, ...pick('banner')]}
        />
      );
    case 'products':
      return (
        <Sel
          name={p + '.collectionId'}
          label="Product collection"
          options={[{ id: '', name: 'Choose a collection' }, ...pick('product-collection')]}
        />
      );
    case 'categories':
      return (
        <Sel
          name={p + '.collectionId'}
          label="Category collection"
          options={[{ id: '', name: 'Choose a collection' }, ...pick('category-collection')]}
        />
      );
  }
  void control;
}
function Gallery({ name }: { name: string }) {
  const { control } = useFormContext();
  const [open, show] = useState(false);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const v = (field.value as string[]) ?? [];
        return (
          <div className="grid gap-2">
            <div className="cu-line">
              {v.map((m, i) => (
                <span key={m + i} className="grid gap-1">
                  <Thumb value={m} size={72} />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => field.onChange(v.filter((_, k) => k !== i))}
                  >
                    Remove
                  </Button>
                </span>
              ))}
            </div>
            <div>
              <Button type="button" variant="outline" onClick={() => show(true)}>
                <Plus /> Add images
              </Button>
            </div>
            {open && (
              <MediaPicker
                multiple
                close={() => show(false)}
                done={(vals) => field.onChange([...v, ...vals])}
              />
            )}
          </div>
        );
      }}
    />
  );
}
/** The visual block editor of pages and articles. Undo and redo cover adding, removing, duplicating and moving blocks. */
export function BlockEditor({ config, name = 'blocks' }: { config: Config; name?: string }) {
  const { watch, setValue } = useFormContext();
  const blocks = (watch(name) ?? []) as Block[];
  const past = useRef<Block[][]>([]);
  const future = useRef<Block[][]>([]);
  const [, tick] = useState(0);
  const put = (next: Block[], record = true) => {
    if (record) {
      past.current.push(blocks);
      future.current = [];
    }
    setValue(name, next, { shouldDirty: true, shouldValidate: true });
    tick((n) => n + 1);
  };
  const undo = () => {
    const p = past.current.pop();
    if (p) {
      future.current.push(blocks);
      put(p, false);
    }
  };
  const redo = () => {
    const f = future.current.pop();
    if (f) {
      past.current.push(blocks);
      put(f, false);
    }
  };
  const move = (i: number, d: number) => {
    const n = blocks.slice();
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x);
    put(n);
  };
  const [type, setType] = useState<(typeof blockTypes)[number]>('paragraph');
  const side = (
    i: number,
    k: 'left' | 'right',
    t: Exclude<(typeof blockTypes)[number], 'columns'>,
  ) => {
    const n = blocks.slice();
    const c = n[i] as Extract<Block, { type: 'columns' }>;
    n[i] = { ...c, [k]: [...c[k], makeBlock(t) as SimpleBlock] };
    put(n);
  };
  return (
    <Panel title="Content blocks">
      <div className="cu-line">
        <label>
          Add a block
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            {blockTypes.map((t) => (
              <option key={t} value={t}>
                {blockNames[t]}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" onClick={() => put([...blocks, makeBlock(type)])}>
          <Plus /> Add block
        </Button>
        <Button type="button" variant="outline" disabled={!past.current.length} onClick={undo}>
          <Undo2 /> Undo
        </Button>
        <Button type="button" variant="outline" disabled={!future.current.length} onClick={redo}>
          <Redo2 /> Redo
        </Button>
      </div>
      {!blocks.length && <p>Add the first block. Pages need at least one block to be published.</p>}
      {blocks.map((b, i) => (
        <div
          key={b.id}
          style={{
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 12,
            display: 'grid',
            gap: 8,
          }}
        >
          <div className="cu-line">
            <strong>
              {i + 1}. {blockNames[b.type]}
            </strong>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={i === 0}
              aria-label={'Move block ' + (i + 1) + ' up'}
              onClick={() => move(i, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={i === blocks.length - 1}
              aria-label={'Move block ' + (i + 1) + ' down'}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={'Duplicate block ' + (i + 1)}
              onClick={() =>
                put([
                  ...blocks.slice(0, i + 1),
                  JSON.parse(JSON.stringify({ ...b, id: id() })),
                  ...blocks.slice(i + 1),
                ])
              }
            >
              <Copy />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={'Remove block ' + (i + 1)}
              onClick={() => put(blocks.filter((_, k) => k !== i))}
            >
              <Trash2 />
            </Button>
          </div>
          {b.type === 'columns' ? (
            <div className="cu-pair">
              {(['left', 'right'] as const).map((k) => (
                <div key={k} className="grid gap-2">
                  <strong>{k === 'left' ? 'Left column' : 'Right column'}</strong>
                  {b[k].map((x, j) => (
                    <div
                      key={x.id}
                      style={{ borderLeft: '3px solid var(--border-strong)', paddingLeft: 8 }}
                      className="grid gap-2"
                    >
                      <div className="cu-line">
                        <span>{blockNames[x.type]}</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={'Remove ' + k + ' block ' + (j + 1)}
                          onClick={() => {
                            const n = blocks.slice();
                            n[i] = { ...b, [k]: b[k].filter((_, m) => m !== j) };
                            put(n);
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      <Fields b={x} p={name + '.' + i + '.' + k + '.' + j} config={config} />
                    </div>
                  ))}
                  <div className="cu-line">
                    {(['paragraph', 'heading', 'image', 'list'] as const).map((t) => (
                      <Button
                        key={t}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => side(i, k, t)}
                      >
                        + {blockNames[t]}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Fields b={b} p={name + '.' + i} config={config} />
          )}
        </div>
      ))}
    </Panel>
  );
}
