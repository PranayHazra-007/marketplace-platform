import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Modal, Page, Panel, Table } from '../../customers/shared/UI';
import { Check, Sel, Text, Area } from '../shared/components/fields';
import { MediaField } from '../shared/components/MediaPicker';
import { resolveRedirect, cmsSource, useCmsConfig, useSend } from '../shared/services/cms-service';
import {
  redirectSchema,
  seoSchema,
  seoTypes,
  type Redirect,
  type Seo as SeoRecord,
} from '../shared/types/domain';
import { Tabs } from '../../shipping/shared/UI';
import { z } from 'zod';
import type { Row } from '../../customers/shared/contracts';

/** Search result and social card. The counts are advice, not limits that a search engine promises. */
function Cards({
  title,
  description,
  path,
  ogTitle,
  ogDescription,
}: {
  title: string;
  description: string;
  path: string;
  ogTitle: string;
  ogDescription: string;
}) {
  return (
    <div className="cu-pair">
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
        <small>Search result preview</small>
        <div style={{ color: '#1a0dab', fontSize: 18 }}>{title || 'No meta title'}</div>
        <div style={{ color: '#006621', fontSize: 12 }}>example.test{path}</div>
        <div style={{ fontSize: 13 }}>{description || 'No meta description'}</div>
        <small>
          Title: {title.length} characters (about 30 to 60 works well). Description:{' '}
          {description.length} (about 70 to 160). These are recommendations, not guaranteed limits.
        </small>
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
        <small>Social sharing card</small>
        <strong style={{ display: 'block' }}>{ogTitle || title || 'No title'}</strong>
        <div style={{ fontSize: 13 }}>{ogDescription || description || 'No description'}</div>
      </div>
    </div>
  );
}
function Editor({ row, close }: { row: Row; close: () => void }) {
  const config = useCmsConfig();
  const send = useSend();
  const type = String(row.context?.type) as (typeof seoTypes)[number];
  const entityId = String(row.context?.entityId);
  const inherited = row.context?.inherited === '1';
  const form = useForm<z.input<typeof seoSchema>>({
    resolver: zodResolver(seoSchema),
    defaultValues: {
      entityType: type,
      entityId,
      title: '',
      description: '',
      canonical: '',
      index: true,
      follow: true,
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      structured: 'None',
      ...(row.context?.seo ? (JSON.parse(row.context.seo) as object) : {}),
    },
  });
  const v = useWatch({ control: form.control });
  return (
    <Modal title={'SEO: ' + row.values.Entity} close={close}>
      <FormProvider {...form}>
        <form
          className="cu"
          noValidate
          onSubmit={form.handleSubmit((data) =>
            send.mutate({ action: 'seoSave', data }, { onSuccess: close }),
          )}
        >
          {inherited && (
            <p role="note">
              The title and description of this {type.toLowerCase()} are managed in its own module.
              Here you can set the canonical address, indexing and social sharing.
            </p>
          )}
          <div className="cu-fields">
            <Text name="title" label="Meta title" maxLength={120} disabled={inherited} />
            <Text
              name="canonical"
              label="Canonical address"
              note="A relative path or an https address. Must be unique."
            />
            <Sel
              name="structured"
              label="Structured data"
              options={['None', 'WebPage', 'Article', 'FAQPage', 'Product', 'Organization']}
            />
            <Text name="ogTitle" label="Social title" maxLength={120} />
          </div>
          <Area
            name="description"
            label="Meta description"
            rows={2}
            maxLength={320}
            note={inherited ? 'Managed in the owning module.' : undefined}
          />
          <Area name="ogDescription" label="Social description" rows={2} maxLength={320} />
          <MediaField name="ogImage" label="Social sharing image" />
          <div className="cu-line">
            <Check name="index" label="Allow indexing" />
            <Check name="follow" label="Allow following links" />
          </div>
          <Cards
            title={String(v.title ?? '')}
            description={String(v.description ?? '')}
            path={String(row.context?.path)}
            ogTitle={String(v.ogTitle ?? '')}
            ogDescription={String(v.ogDescription ?? '')}
          />
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <Button type="submit" disabled={send.isPending}>
              Save SEO record
            </Button>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </FormProvider>
      {config.data ? null : null}
    </Modal>
  );
}
function RedirectEditor({ row, close }: { row?: Row; close: () => void }) {
  const send = useSend();
  const form = useForm<z.input<typeof redirectSchema>>({
    resolver: zodResolver(redirectSchema),
    defaultValues: {
      source: row ? String(row.values.Source) : '',
      destination: row ? String(row.values.Destination) : '',
      type: (row?.values.Type as Redirect['type']) ?? 'Permanent (301)',
      active: row ? row.context?.active === '1' : true,
    },
  });
  return (
    <Modal title={row ? 'Edit redirect' : 'New redirect'} close={close}>
      <FormProvider {...form}>
        <form
          className="cu"
          noValidate
          onSubmit={form.handleSubmit((data) =>
            send.mutate({ action: 'redirectSave', id: row?.id ?? '', data }, { onSuccess: close }),
          )}
        >
          <div className="cu-fields">
            <Text
              name="source"
              label="Source path"
              note="Starts with /. Reserved application paths are refused."
            />
            <Text name="destination" label="Destination" note="A path or an https address." />
            <Sel name="type" label="Type" options={['Permanent (301)', 'Temporary (302)']} />
          </div>
          <Check name="active" label="Active" />
          <p>
            This is a simulation. A real 301 or 302 response has to come from the hosting layer.
          </p>
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <Button type="submit" disabled={send.isPending}>
              Save redirect
            </Button>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
function Resolver() {
  const [path, setPath] = useState('/deals');
  const [out, setOut] = useState<Awaited<ReturnType<typeof resolveRedirect>>>();
  const [error, setError] = useState('');
  return (
    <Panel title="Preview redirect resolution">
      <div className="cu-line">
        <label className="cu-search">
          Path
          <input value={path} onChange={(e) => setPath(e.target.value)} />
        </label>
        <Button
          onClick={() => {
            setError('');
            resolveRedirect(path)
              .then(setOut)
              .catch((e: Error) => setError(e.message));
          }}
        >
          Resolve
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {out && (
        <p role="status">
          {out.chain.join(' → ')} ({out.hops} hop{out.hops === 1 ? '' : 's'})
          {out.loop ? ' · loop detected' : ''}. {out.note}
        </p>
      )}
    </Panel>
  );
}
export default function Seo() {
  const [params, set] = useSearchParams();
  const view =
    ['Records', 'Sitemap', 'Redirects'].find((v) => v === params.get('view')) ?? 'Records';
  const [row, open] = useState<Row>();
  const [red, openRed] = useState<{ row?: Row } | null>(null);
  const send = useSend();
  return (
    <Page
      title="SEO management"
      description="Metadata contracts for the future Customer Website. No production indexing, sitemap or ranking exists in this demo."
      actions={
        view === 'Redirects' ? <Button onClick={() => openRed({})}>New redirect</Button> : undefined
      }
    >
      <Tabs
        label="SEO views"
        names={['Records', 'Sitemap', 'Redirects']}
        value={view}
        set={(v) => set({ view: v }, { replace: true })}
      />
      {view === 'Records' && (
        <Table
          key="records"
          resource="customers"
          source={cmsSource('seo', 'Entity, title or path')}
          filters={{
            entityType: seoTypes,
            issue: [
              'Has issues',
              'Missing meta title',
              'Missing meta description',
              'Duplicate meta title',
              'Duplicate meta description',
              'Duplicate slug',
              'Image without alt text',
            ],
          }}
          columns

          actions={(r) => ({ 'Edit SEO': () => open(r) })}
        />
      )}
      {view === 'Sitemap' && (
        <Table
          key="sitemap"
          resource="customers"
          source={cmsSource('seo', 'Path')}
          fixed={{ view: 'Sitemap' }}
          filters={{ entityType: seoTypes }}
        />
      )}
      {view === 'Redirects' && (
        <>
          <Resolver />
          <Table
            key="redirects"
            resource="customers"
            source={cmsSource('redirects', 'Path')}
            filters={{ status: ['Active', 'Inactive'] }}
            columns

            actions={(r) => ({
              Edit: () => openRed({ row: r }),
              [r.context?.active === '1' ? 'Deactivate' : 'Activate']: () =>
                send.mutate({
                  action: 'redirectSave',
                  id: r.id,
                  data: {
                    source: String(r.values.Source),
                    destination: String(r.values.Destination),
                    type: r.values.Type as Redirect['type'],
                    active: r.context?.active !== '1',
                  },
                }),
            })}
          />
        </>
      )}
      {row && <Editor key={row.id} row={row} close={() => open(undefined)} />}
      {red && <RedirectEditor row={red.row} close={() => openRed(null)} />}
      <p>
        <Link className="underline" to="/admin/cms/pages">
          Edit page content
        </Link>
      </p>
    </Page>
  );
}
export type { SeoRecord };
