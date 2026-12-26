import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { Records } from '../../payments/shared/UI';
import { when } from '../../payments/shared/format';
import { AdminRender } from '../shared/components/Preview';
import { Go } from '../shared/components/Go';
import { Img } from '../shared/renderers/parts';
import { useMediaDetail, useSend } from '../shared/services/cms-service';
import { kindPaths, root } from '../shared/types/domain';

export default function MediaDetails() {
  const { id = '' } = useParams();
  const q = useMediaDetail(id);
  const send = useSend();
  const nav = useNavigate();
  const [edit, setEdit] = useState<{
    displayName: string;
    alt: string;
    caption: string;
    description: string;
    tags: string;
  } | null>(null);
  const [zoom, setZoom] = useState(false);
  if (!q.data) return <Wait query={q} />;
  const { asset: a, usage, folder } = q.data;
  const upload = a.source === 'Upload';
  return (
    <Page
      title={a.displayName}
      description={a.source + ' · ' + a.type + ' · ' + a.mime}
      actions={<Go to="media">Media library</Go>}
    >
      <Panel title="Preview">
        <AdminRender>
          {a.type === 'Image' ? (
            <Img
              src={a.ref}
              alt={a.alt}
              fit="contain"
              style={{
                width: '100%',
                maxWidth: zoom ? 1000 : 420,
                aspectRatio: '1 / 1',
                cursor: 'zoom-in',
                background: 'var(--subtle)',
              }}
            />
          ) : a.type === 'Video' ? (
            <video controls src={a.ref} style={{ maxWidth: 520, width: '100%' }} />
          ) : (
            <p>No preview for this file type.</p>
          )}
        </AdminRender>
        {a.type === 'Image' && (
          <div className="cu-line">
            <Button variant="outline" onClick={() => setZoom(!zoom)}>
              {zoom ? 'Fit' : 'Zoom'}
            </Button>
            <Button variant="outline" asChild>
              <a href={a.ref} download={a.name}>
                Download
              </a>
            </Button>
          </div>
        )}
      </Panel>
      <Panel title="Details">
        <Facts
          data={{
            File: a.name,
            Dimensions: a.width ? a.width + ' × ' + a.height : '—',
            Size: a.size ? (a.size / 1024).toFixed(0) + ' KB' : '—',
            Folder: folder || '—',
            Tags: a.tags.join(', ') || '—',
            'Alt text': a.alt || 'Missing',
            Caption: a.caption || '—',
            Uploaded: a.uploadedAt ? when(a.uploadedAt) + ' by ' + a.uploadedBy : '—',
          }}
        />
        {upload && !edit && (
          <Button
            variant="outline"
            onClick={() =>
              setEdit({
                displayName: a.displayName,
                alt: a.alt,
                caption: a.caption,
                description: a.description,
                tags: a.tags.join(', '),
              })
            }
          >
            Edit details
          </Button>
        )}
        {upload && edit && (
          <form
            className="cu"
            onSubmit={(e) => {
              e.preventDefault();
              send.mutate(
                {
                  action: 'mediaUpdate',
                  id: a.id,
                  data: {
                    displayName: edit.displayName,
                    alt: edit.alt,
                    caption: edit.caption,
                    description: edit.description,
                    folderId: a.folderId,
                    tags: edit.tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  },
                },
                { onSuccess: () => setEdit(null) },
              );
            }}
          >
            <div className="cu-fields">
              <label>
                Display name
                <input
                  value={edit.displayName}
                  onChange={(e) => setEdit({ ...edit, displayName: e.target.value })}
                />
              </label>
              <label>
                Alt text
                <input
                  value={edit.alt}
                  onChange={(e) => setEdit({ ...edit, alt: e.target.value })}
                />
              </label>
              <label>
                Caption
                <input
                  value={edit.caption}
                  onChange={(e) => setEdit({ ...edit, caption: e.target.value })}
                />
              </label>
              <label>
                Tags
                <input
                  value={edit.tags}
                  onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                />
              </label>
            </div>
            <div className="cu-line">
              <Button type="submit" disabled={send.isPending}>
                Save
              </Button>
              <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
        {!upload && <p>This image belongs to another module. Edit it there.</p>}
      </Panel>
      <Panel title="Where it is used">
        <Records
          columns={['Content', 'Type', 'State']}
          empty="Nothing uses this file."
          rows={usage.map((u) => ({
            id: u.kind + u.id + u.where,
            cells: [
              u.kind === 'seo' || u.kind === 'settings' ? (
                u.title
              ) : (
                <Link
                  key="l"
                  className="underline"
                  to={
                    root +
                    (kindPaths[u.kind as keyof typeof kindPaths] ?? '') +
                    (u.kind === 'homepage' || u.kind === 'footer' ? '' : '/' + u.id)
                  }
                >
                  {u.title}
                </Link>
              ),
              u.kind,
              u.where,
            ],
          }))}
        />
        {upload && (
          <Button
            variant="destructive"
            disabled={usage.length > 0 || send.isPending}
            onClick={() => {
              if (window.confirm('Delete this file? This cannot be undone.'))
                send.mutate(
                  { action: 'mediaDelete', id: a.id },
                  { onSuccess: () => void nav(root + 'media', { replace: true }) },
                );
            }}
          >
            Delete unused media
          </Button>
        )}
        {usage.length > 0 && (
          <p>A file used by live content, a draft or a kept version cannot be deleted.</p>
        )}
        {send.error && <p role="alert">{send.error.message}</p>}
      </Panel>
    </Page>
  );
}
