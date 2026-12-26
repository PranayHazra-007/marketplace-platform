import { useState } from 'react';
import { Panel, Select } from '../../customers/shared/UI';
import { audienceModes } from '../constants';
import { useConfig } from '../hooks/use-notifications';
import { previewAudience } from '../services/notifications';
import { useQuery } from '@tanstack/react-query';
import type { AudienceSpec, RecipientType } from '../types';
import { ConditionsEditor, RecipientPicker, fieldsOf } from './Pickers';

const specificType: Record<string, RecipientType> = {
  'Specific customers': 'Customer',
  'Specific sellers': 'Seller',
  'Specific delivery agents': 'Delivery Agent',
  'Specific admin users': 'Admin',
};
/** Who gets the notification. A count shows how many people match now. */
export function AudienceFields({
  value,
  onChange,
}: {
  value: AudienceSpec;
  onChange: (v: AudienceSpec) => void;
}) {
  const config = useConfig();
  const [names, setNames] = useState<Record<string, string>>({});
  const estimate = useQuery({
    queryKey: ['admin', 'notifications', 'estimate', value],
    queryFn: () => previewAudience(value),
    retry: false,
    enabled: value.mode !== 'Audience segment' || !!value.segmentId,
  });
  const type = specificType[value.mode];
  return (
    <div className="grid gap-3">
      <Select
        title="Target audience"
        empty=""
        value={value.mode}
        options={audienceModes}
        set={(mode) =>
          onChange({ ...value, mode: mode as AudienceSpec['mode'], ids: [], segmentId: '' })
        }
      />
      {type && (
        <RecipientPicker
          type={type}
          value={value.ids}
          names={names}
          remember={(id, n) => setNames((x) => ({ ...x, [id]: n }))}
          onChange={(ids) => onChange({ ...value, ids })}
        />
      )}
      {value.mode === 'Audience segment' && (
        <Select
          title="Audience segment"
          empty="Choose a segment"
          value={value.segmentId}
          options={(config.data?.segments ?? [])
            .filter((g) => g.status === 'Active')
            .map((g) => ({ id: g.id, name: g.name + ' · ' + g.recipientType }))}
          set={(segmentId) => onChange({ ...value, segmentId })}
        />
      )}
      {value.mode === 'Custom filters' && (
        <>
          <Select
            title="Recipient type"
            empty=""
            value={value.recipientType}
            options={['Customer', 'Seller', 'Delivery Agent', 'Admin']}
            set={(t) => onChange({ ...value, recipientType: t as RecipientType, conditions: [] })}
          />
          <ConditionsEditor
            value={value.conditions}
            fields={fieldsOf(value.recipientType)}
            onChange={(conditions) => onChange({ ...value, conditions })}
          />
        </>
      )}
      <Panel title="Estimated audience">
        {estimate.isPending && <p role="status">Counting…</p>}
        {estimate.isError && <p role="alert">{estimate.error.message}</p>}
        {estimate.data && (
          <>
            <p role="status">
              <strong>{estimate.data.eligible.toLocaleString('en-IN')}</strong> eligible{' '}
              {estimate.data.eligible === 1 ? 'person' : 'people'}. The mock send handles up to{' '}
              {estimate.data.batch} of them, so {estimate.data.processed} would be processed.
            </p>
            {estimate.data.eligible === 0 && (
              <p role="alert">Nobody matches. A notification without recipients cannot be sent.</p>
            )}
            <small>
              Examples:{' '}
              {estimate.data.sample.map((p) => p.name + ' (' + p.type + ')').join(', ') || 'none'}
            </small>
          </>
        )}
      </Panel>
    </div>
  );
}
