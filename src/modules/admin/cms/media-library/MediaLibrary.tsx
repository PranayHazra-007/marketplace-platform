import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Menu, Page, Panel, Select, Table, Wait } from '../../customers/shared/UI';
import { Records } from '../../payments/shared/UI';
import { Dropzone } from '../shared/components/MediaPicker';
import { Thumb } from '../shared/components/Thumb';
import { cmsSource, useCmsConfig, useCmsList, useSend } from '../shared/services/cms-service';
import { mediaTypes, root } from '../shared/types/domain';
import { Tabs } from '../../shipping/shared/UI';
import { useCmsAsk } from '../shared/hooks/use-ask';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { badge } from '../../payments/shared/format';

const sizes = ['Under 1 MB', '1 to 5 MB', 'Over 5 MB'];
function Folders() {
  const config = useCmsConfig();
  const send = useSend();
  const [name, setName] = useState('');
  return (
    <Panel title="Folders">
      <Records
        columns={['Folder', 'Files', 'Actions']}
        empty="No folder yet."
        rows={(config.data?.folders ?? []).map((f) => ({
          id: f.id,
          cells: [
            f.name,
            config.data!.media.filter((m) => m.folderId === f.id).length,
            <Button
              key="d"
              size="sm"
              variant="outline"
              onClick={() => send.mutate({ action: 'folderDelete', id: f.id })}
            >
              Delete
            </Button>,
          ],
        }))}
      />
      <form
        className="cu-line"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate(
            { action: 'folderSave', id: '', name, parentId: '' },
            { onSuccess: () => setName('') },
          );
        }}
      >
        <label>
          New folder
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <Button type="submit" disabled={!name.trim() || send.isPending}>
          Add folder
        </Button>
      </form>
      {send.error && <p role="alert">{send.error.message}</p>}
    </Panel>
  );
}
function Grid() {
  const [search, find] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const q = useCmsList('media', { search, type, page: String(page), view: 'Grid' });
  return (
    <Panel>
      <div className="cu-line">
        <label className="cu-search">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <Select
          title="Type"
          value={type}
          set={(v) => {
            setType(v);
            setPage(1);
          }}
          options={mediaTypes}
        />
      </div>
      {!q.data ? (
        <Wait query={q} />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              gap: 12,
            }}
          >
            {q.data.rows.map((r) => (
              <Link
                key={r.id}
                to={root + 'media/' + r.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 6,
                  display: 'grid',
                  gap: 4,
                }}
              >
                {r.context?.type === 'Image' ? (
                  <Thumb value={String(r.context.ref)} size={136} alt={String(r.context.alt)} />
                ) : (
                  <div style={{ height: 136, display: 'grid', placeItems: 'center' }}>
                    {String(r.context?.type)}
                  </div>
                )}
                <strong
                  style={{
                    fontSize: 12,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {String(r.values.Media)}
                </strong>
                <small>
                  {r.values.Source} · {r.values.Dimensions}
                </small>
              </Link>
            ))}
          </div>
          <div className="cu-line">
            <span>{q.data.total} files</span>
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page * 24 >= q.data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </Panel>
  );
}
export default function MediaLibrary() {
  const [params, set] = useSearchParams();
  const view = params.get('view') === 'List' ? 'List' : 'Grid';
  const config = useCmsConfig();
  const { dialog } = useCmsAsk();
  const send = useSend();
  const used = config.data ? config.data.media.reduce((n, m) => n + m.size, 0) / 1_048_576 : 0;
  const warn = config.data && used >= config.data.settings.storageWarningMb;
  return (
    <Page
      title="Media library"
      description="Uploads are kept in the browser. Product, category, brand and store images stay where they are and are listed here, not copied."
    >
      {config.data && <Dropzone settings={config.data.settings} />}
      {warn && (
        <p role="alert">
          Storage use is above the warning level of {config.data!.settings.storageWarningMb} MB.
          Delete unused files.
        </p>
      )}
      <Tabs
        label="Media view"
        names={['Grid', 'List']}
        value={view}
        set={(v) => set({ view: v }, { replace: true })}
      />
      {view === 'Grid' ? (
        <Grid />
      ) : (
        <Table
          resource="customers"
          source={cmsSource('media', 'Name, alt text or tag')}
          filters={{
            type: mediaTypes,
            source: ['Upload', 'Catalog'],
            folder: config.data?.folders.map((f) => ({ id: f.id, name: f.name })) ?? [],
            tag: 'options',
            size: sizes,
            from: 'date',
            to: 'date',
          }}
          columns
          to={(r) => root + 'media/' + r.id}
          actions={(r) => ({
            'View media': root + 'media/' + r.id,
            'Delete unused media':
              r.context?.source === 'Upload' &&
              r.context.used === '0' &&
              (() => {
                if (window.confirm('Delete this file? This cannot be undone.'))
                  send.mutate({ action: 'mediaDelete', id: r.id });
              }),
          })}
        />
      )}
      <Folders />
      {dialog}
      <span hidden>
        {badge('Active')}
        <Menu actions={{}} />
      </span>
    </Page>
  );
}
