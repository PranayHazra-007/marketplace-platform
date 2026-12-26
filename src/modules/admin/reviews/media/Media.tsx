import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { badge } from '../../payments/shared/format';
import { Page, Panel, Select, Table, Wait } from '../../customers/shared/UI';
import { mediaTypes, root } from '../shared/domain';
import { asks } from '../shared/asks';
import { reviewsSource, useReviews } from '../shared/service';
import { MediaThumb, useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

const statuses = ['Pending Review', 'Approved', 'Rejected'];
const visibility = ['Not Published', 'Published', 'Hidden'];
export default function Media() {
  const { key, initial } = useStart();
  const [view, setView] = useState<'Table' | 'Gallery'>('Table');
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Review media"
      description="Pictures and videos that customers attached. Hiding one file never rejects the whole review."
      actions={
        <div className="cu-line" role="group" aria-label="View">
          {(['Table', 'Gallery'] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? 'default' : 'outline'}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v} view
            </Button>
          ))}
        </div>
      }
    >
      {view === 'Table' ? (
        <Table
          key={key}
          resource="customers"
          source={reviewsSource('media', 'Media, file, review, product or customer')}
          initial={initial}
          filters={{ product: 'text', type: mediaTypes, status: statuses, visibility }}
          columns
          to={(r) => root + 'media/' + r.id}
          actions={(r) => {
            const x = r.context ?? {};
            return {
              'View media details': root + 'media/' + r.id,
              'View associated review': root + 'products/' + r.values.Review,
              'Approve media': x['can-approve'] === '1' && (() => ask(asks.media(r.id, 'approve'))),
              'Hide media': x['can-hide'] === '1' && (() => ask(asks.media(r.id, 'hide'))),
              'Restore media': x['can-restore'] === '1' && (() => ask(asks.media(r.id, 'restore'))),
            };
          }}
        />
      ) : (
        <Gallery initial={initial} ask={ask} />
      )}
      {dialog}
    </Page>
  );
}

function Gallery({
  initial,
  ask,
}: {
  initial: Record<string, string>;
  ask: ReturnType<typeof useAsk>['ask'];
}) {
  const [f, set] = useState<Record<string, string>>(initial);
  const page = Number(f.page || 1);
  const q = useReviews('media', f);
  const update = (next: Record<string, string>) => set({ ...f, page: '1', ...next });
  return (
    <Panel>
      <div className="cu-line">
        <label className="cu-search">
          Search
          <input
            type="search"
            value={f.search ?? ''}
            placeholder="Media, file, review, product or customer"
            onChange={(e) => update({ search: e.target.value })}
          />
        </label>
        <Select title="Type" value={f.type} options={mediaTypes} set={(v) => update({ type: v })} />
        <Select
          title="Moderation"
          value={f.status}
          options={statuses}
          set={(v) => update({ status: v })}
        />
        <Select
          title="Visibility"
          value={f.visibility}
          options={visibility}
          set={(v) => update({ visibility: v })}
        />
      </div>
      {!q.data || q.error ? (
        <Wait query={q} />
      ) : !q.data.rows.length ? (
        <p>No media matches the filters.</p>
      ) : (
        <div className="cu-line" style={{ alignItems: 'flex-start' }}>
          {q.data.rows.map((r) => (
            <figure key={r.id} className="grid gap-1" style={{ width: 190 }}>
              <MediaThumb
                large
                media={{
                  ref: r.context?.ref ?? '',
                  name: String(r.values.File),
                  type: String(r.values.Type) as 'Review Image',
                  mime: r.context?.mime ?? '',
                  description: r.context?.description ?? '',
                }}
              />
              <figcaption>
                <Link className="underline" to={root + 'media/' + r.id}>
                  {r.id}
                </Link>
                <br />
                <small>{String(r.values.Product)}</small>
                <br />
                {badge(String(r.values['Media status']))} {badge(String(r.values.Visibility))}
              </figcaption>
              <div className="cu-line">
                {r.context?.['can-approve'] === '1' && (
                  <Button permission="reviews.approve" size="sm" onClick={() => ask(asks.media(r.id, 'approve'))}>
                    Approve
                  </Button>
                )}
                {r.context?.['can-hide'] === '1' && (
                  <Button size="sm" variant="outline" onClick={() => ask(asks.media(r.id, 'hide'))}>
                    Hide
                  </Button>
                )}
                {r.context?.['can-restore'] === '1' && (
                  <Button permission="reviews.update"
                    size="sm"
                    variant="outline"
                    onClick={() => ask(asks.media(r.id, 'restore'))}
                  >
                    Restore
                  </Button>
                )}
              </div>
            </figure>
          ))}
        </div>
      )}
      {q.data && (
        <div className="cu-line">
          <span>
            {q.data.total} files · Page {page} of {Math.max(1, Math.ceil(q.data.total / 15))}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => set({ ...f, page: String(page - 1) })}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page * 15 >= q.data.total}
            onClick={() => set({ ...f, page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      )}
    </Panel>
  );
}
