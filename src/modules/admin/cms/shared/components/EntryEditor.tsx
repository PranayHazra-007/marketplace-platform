import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState, type ReactNode } from 'react';
import { FormProvider, useForm, type FieldValues } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { useCmsConfig, useEntry, useSend, validateContent } from '../services/cms-service';
import {
  contentSchemas,
  kindNames,
  kindPaths,
  root,
  type Config,
  type EntryDetail,
  type Kind,
  type Validation,
} from '../types/domain';
import { Go } from './Go';
import { PreviewPanel } from './PreviewPanel';
import { Issues, UsedBy, Workflow } from './Workflow';
import { Versions } from './Versions';

export type EditorProps = { config: Config; detail?: EntryDetail; values: FieldValues };
/**
 * The create and edit page of every kind of content. React Hook Form holds the values, the same Zod
 * schema as the server checks them, and saving always writes a new draft version.
 */
export function EntryEditor({
  kind,
  noun,
  blank,
  children,
  live,
}: {
  kind: Kind;
  noun: string;
  blank: (config: Config) => FieldValues;
  children: (p: EditorProps) => ReactNode;
  live?: (values: FieldValues, config: Config) => ReactNode;
}) {
  const { id = '' } = useParams();
  const config = useCmsConfig();
  const entry = useEntry(kind, id);
  const single = kind === 'homepage' || kind === 'footer';
  if (!config.data) return <Wait query={config} />;
  if ((id || single) && !entry.data) return <Wait query={entry} />;
  const detail = entry.data;
  if (detail?.entry.status === 'Archived')
    return (
      <Page title={'Archived ' + noun} description="Archived content is read-only.">
        <Go to={kindPaths[kind] + '/' + id}>Open details</Go>
      </Page>
    );
  return (
    <Inner
      key={id || 'new'}
      kind={kind}
      noun={noun}
      config={config.data}
      detail={detail}
      initial={detail ? (detail.entry.draft as FieldValues) : blank(config.data)}
      live={live}
    >
      {children}
    </Inner>
  );
}
function Inner({
  kind,
  noun,
  config,
  detail,
  initial,
  children,
  live,
}: {
  kind: Kind;
  noun: string;
  config: Config;
  detail?: EntryDetail;
  initial: FieldValues;
  children: (p: EditorProps) => ReactNode;
  live?: (v: FieldValues, c: Config) => ReactNode;
}) {
  const form = useForm<FieldValues>({
    resolver: zodResolver(contentSchemas[kind] as never),
    defaultValues: initial,
    mode: 'onTouched',
  });
  const send = useSend();
  const nav = useNavigate();
  const committed = useRef(false);
  const [notes, setNotes] = useState('');
  const [check, setCheck] = useState<Validation>();
  const { formState, handleSubmit, getValues, reset, watch } = form;
  const path = kindPaths[kind];
  const values = watch();
  const save = handleSubmit((data) =>
    send.mutate(
      {
        action: 'save',
        kind,
        id: detail?.entry.id ?? '',
        data,
        revision: detail?.entry.revision ?? null,
        notes,
      },
      {
        onSuccess: ({ id }) => {
          committed.current = true;
          setNotes('');
          setCheck(undefined);
          if (detail) reset(data);
          else void nav(root + path + '/' + id + '/edit', { replace: true });
        },
      },
    ),
  );
  return (
    <Page
      title={detail ? 'Edit ' + detail.entry.title : 'Create ' + noun}
      description={
        'Saving creates a new draft version. Nothing reaches the storefront until it is published.'
      }
      actions={
        <Go
          to={
            kind === 'homepage' || kind === 'footer'
              ? 'overview'
              : path + (detail ? '/' + detail.entry.id : '')
          }
        >
          Cancel
        </Go>
      }
    >
      <UnsavedWarning dirty={formState.isDirty} pending={send.isPending} committed={committed} />
      <FormProvider {...form}>
        <form
          className="cu"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {children({ config, detail, values })}
          {live && <Panel title="Live preview">{live(values, config)}</Panel>}
          {Object.keys(formState.errors).length > 0 && (
            <p role="alert">Fix the highlighted fields to save.</p>
          )}
          {send.error && <p role="alert">{send.error.message}</p>}
          <div className="cu-line">
            <label className="cu-search">
              Revision note (optional)
              <input value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <Button type="submit" disabled={send.isPending}>
              {send.isPending ? 'Saving…' : detail ? 'Save draft' : 'Create draft'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void validateContent({ kind, id: detail?.entry.id, data: getValues() }).then(
                  setCheck,
                )
              }
            >
              Check content
            </Button>
            <Go to={path}>Back to list</Go>
          </div>
        </form>
      </FormProvider>
      <Issues v={check ?? (formState.isDirty ? undefined : detail?.validation)} />
      {detail && (
        <>
          <Workflow detail={detail} kind={kind} />
          <PreviewPanel id={detail.entry.id} />
          <UsedBy detail={detail} />
          <Versions detail={detail} />
        </>
      )}
      {!detail && (
        <p>
          {kindNames[kind]} can be previewed, reviewed and published after the first draft is saved.
        </p>
      )}
    </Page>
  );
}
