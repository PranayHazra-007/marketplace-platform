import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Panel, Select } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { useSend, useSupport } from '../hooks/use-support';
import type { CannedResponse, SupportSettings, SupportTicket, TicketAttachment } from '../types';
import { fillTemplate, publicConversation } from '../utils/conversation';
import { AttachmentInput, AttachmentList } from './ui';

const senders = [
  { id: 'Agent', name: 'Assigned agent' },
  { id: 'Admin', name: 'Admin (me)' },
  { id: 'Requester', name: 'Requester (simulated)' },
  { id: 'Seller', name: 'Seller (simulated)' },
] as const;

export function Conversation({
  ticket,
  agentName,
  settings,
}: {
  ticket: SupportTicket;
  agentName: string;
  settings: SupportSettings;
}) {
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [as, setAs] = useState<(typeof senders)[number]['id']>('Agent');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<TicketAttachment[]>([]);
  const [requesterView, setRequesterView] = useState(false);
  const [preview, setPreview] = useState(false);
  const send = useSend();
  const templates = useSupport<CannedResponse[]>('templates').data?.filter((t) => t.active) ?? [];
  const closed = ['Closed', 'Cancelled'].includes(ticket.status);
  const messages = requesterView ? publicConversation(ticket.messages) : ticket.messages;
  return (
    <Panel title="Conversation">
      <label className="cu-check">
        <input
          type="checkbox"
          checked={requesterView}
          onChange={(e) => setRequesterView(e.target.checked)}
        />
        Show only what the requester sees
      </label>
      {!messages.length && <p>No messages yet.</p>}
      <ol className="grid gap-3">
        {messages.map((m) => (
          <li
            key={m.id}
            className={
              'rounded-md border p-3 ' +
              (m.kind === 'internal' ? 'border-dashed border-amber-500 bg-amber-500/10' : '')
            }
          >
            <div className="cu-cell flex-wrap">
              <strong>{m.author}</strong>
              {badge(m.kind === 'internal' ? 'Internal note' : m.authorType)}
              <time dateTime={m.at}>{when(m.at)}</time>
            </div>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
            <AttachmentList files={m.attachments} />
          </li>
        ))}
      </ol>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate(
            mode === 'note'
              ? { action: 'note', id: ticket.id, body, attachments: files }
              : { action: 'reply', id: ticket.id, as, body, attachments: files },
            {
              onSuccess: () => {
                setBody('');
                setFiles([]);
                setPreview(false);
              },
            },
          );
        }}
      >
        <div className="cu-fields">
          <Select
            title="Message type"
            empty=""
            value={mode}
            set={(v) => setMode(v as 'reply' | 'note')}
            options={[
              { id: 'reply', name: 'Public reply' },
              { id: 'note', name: 'Internal note' },
            ]}
          />
          {mode === 'reply' && (
            <Select
              title="Send as"
              empty=""
              value={as}
              set={(v) => setAs(v as typeof as)}
              options={senders}
            />
          )}
          <Select
            title="Canned response"
            empty="Insert a template…"
            value=""
            set={(id) => {
              const t = templates.find((x) => x.id === id);
              if (t) setBody(fillTemplate(t.body, ticket, agentName));
            }}
            options={templates}
          />
        </div>
        <label>
          {mode === 'note' ? 'Internal note (never shown to the requester)' : 'Reply'}
          <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <AttachmentInput value={files} set={setFiles} rules={settings} />
        {preview && (
          <div className="rounded-md border p-3" aria-label="Reply preview">
            <p className="whitespace-pre-wrap break-words">{body || 'Nothing to preview.'}</p>
          </div>
        )}
        {closed && mode === 'reply' && <p>Reopen the ticket to reply.</p>}
        <div className="cu-line">
          <Button
            type="submit"
            disabled={send.isPending || !body.trim() || (closed && mode === 'reply')}
          >
            {send.isPending ? 'Saving…' : mode === 'note' ? 'Add note' : 'Send mock reply'}
          </Button>
          <Button type="button" variant="outline" onClick={() => setPreview(!preview)}>
            {preview ? 'Hide preview' : 'Preview'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
