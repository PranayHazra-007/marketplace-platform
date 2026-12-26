import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Menu, Page, Panel, Select, Table, Wait } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { Go } from '../shared/components/Go';
import { common } from '../shared/components/Listing';
import { Thumb } from '../shared/components/Thumb';
import { useEntryActions } from '../shared/hooks/use-ask';
import { cmsSource, useCmsList } from '../shared/services/cms-service';
import { Tabs } from '../../shipping/shared/UI';
import { devices, placements, root } from '../shared/types/domain';

function Grid() {
  const [search, find] = useState('');
  const [placement, setPlacement] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const q = useCmsList('banners', { search, placement, status, page: String(page), view: 'Grid' });
  const { actions, dialog } = useEntryActions();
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
          title="Placement"
          value={placement}
          set={(v) => {
            setPlacement(v);
            setPage(1);
          }}
          options={placements}
        />
        <Select
          title="Status"
          value={status}
          set={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            'Draft',
            'Pending Review',
            'Approved',
            'Scheduled',
            'Published',
            'Unpublished',
            'Archived',
          ]}
        />
      </div>
      {!q.data ? (
        <Wait query={q} />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 14,
            }}
          >
            {q.data.rows.map((r) => (
              <article
                key={r.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 12,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <a
                  href={root + 'banners/' + r.id}
                  onClick={(e) => {
                    e.preventDefault();
                    window.history.pushState({}, '', root + 'banners/' + r.id);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  style={{ display: 'block' }}
                >
                  <Thumb value={String(r.image ?? '')} size={236} alt={String(r.values.Banner)} />
                </a>
                <div className="cu-line justify-between">
                  <strong>{r.values.Banner}</strong>
                  <Menu actions={actions(r)} />
                </div>
                <div className="cu-line">
                  {badge(String(r.values.Status))}
                  {badge(String(r.values.Visibility))}
                </div>
                <small>
                  {r.values.Placement} · {r.values.Devices}
                </small>
              </article>
            ))}
            {!q.data.rows.length && <p>No banner matches.</p>}
          </div>
          <div className="cu-line">
            <span>{q.data.total} banners</span>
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
      {dialog}
    </Panel>
  );
}
export default function Banners() {
  const [params, set] = useSearchParams();
  const view = params.get('view') === 'Grid' ? 'Grid' : 'Table';
  const { actions, dialog } = useEntryActions();
  return (
    <Page
      title="Banners"
      description="Banners for the homepage, categories, campaigns and the announcement bar. Images come from the media library."
      actions={
        <Go to="banners/create" variant="default">
          Create banner
        </Go>
      }
    >
      <Tabs
        label="Banner view"
        names={['Table', 'Grid']}
        value={view}
        set={(v) => set({ view: v }, { replace: true })}
      />
      {view === 'Grid' ? (
        <Grid />
      ) : (
        <Table
          resource="customers"
          source={cmsSource('banners', 'Name, code or placement')}
          filters={{ ...common, placement: placements, campaign: 'options', device: devices }}
          columns
          bulk={() => null}
          to={(r) => root + 'banners/' + r.id}
          actions={(r) => ({ 'View banner': root + 'banners/' + r.id, ...actions(r) })}
        />
      )}
      {dialog}
    </Page>
  );
}
