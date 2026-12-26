import { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/modules/admin/customers/shared/UI';
import { useAction } from '../hooks/use-analytics';
import { analytics } from '../services/analytics-api';
import type { CustomReportConfig, ReportParams } from '../types';

export function SaveReportDialog({
  kind,
  title,
  params,
  config,
  id,
  name: initial = '',
  description: text = '',
}: {
  kind: string;
  title: string;
  params?: ReportParams;
  config?: CustomReportConfig;
  id?: string;
  name?: string;
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initial || title);
  const [description, setDescription] = useState(text);
  const [error, setError] = useState('');
  const save = useAction(
    () => {
      const body = {
        name,
        description,
        kind,
        params: kind === 'custom' ? null : params,
        config: kind === 'custom' ? config : null,
      };
      return id ? analytics.update(id, body) : analytics.save(body);
    },
    id ? 'Saved report updated.' : 'Report saved.',
    () => setOpen(false),
  );
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        <Save /> {id ? 'Update saved report' : 'Save report'}
      </Button>
      {open && (
        <Modal title={id ? 'Update saved report' : 'Save report'} close={() => setOpen(false)}>
          <p>
            The settings are saved: filters, dates and grouping. The figures are calculated again
            each time the report is opened.
          </p>
          <label>
            Name
            <input
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </label>
          <label>
            Description (optional)
            <textarea
              value={description}
              maxLength={300}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="ra-error">
              {error}
            </p>
          )}
          <div className="cu-line">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={save.isPending}
              onClick={() => save.mutate(undefined, { onError: (e) => setError(e.message) })}
            >
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
