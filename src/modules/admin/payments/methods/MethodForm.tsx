import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { paymentMethods } from '../../dashboard/types';
import { Fields, Panel, Select } from '../../customers/shared/UI';
import { icons, methodSchema, type Config, type MethodInput } from '../shared/domain';
import { useSend } from '../shared/service';
import { rupees, toMinor } from '../shared/format';

/** Also used for the COD section of Payment Settings, so COD limits have a single source. */
export function MethodForm({
  method,
  config,
  onLimitsDirty,
  onSaved,
}: {
  method: MethodInput;
  config: Config;
  /** Shows only the limits. The host page owns the unsaved warning: the router allows one blocker. */
  onLimitsDirty?: (dirty: boolean) => void;
  onSaved?: (id: string) => void;
}) {
  const start = {
    ...method,
    minimumOrder: rupees(method.minimum),
    maximumOrder: rupees(method.maximum),
    feePercent: method.feeBasisPoints / 100,
    fixedFee: rupees(method.feeFixed),
  };
  const [draft, set] = useState<typeof start>();
  const d = draft ?? start;
  const limitsOnly = !!onLimitsDirty;
  useEffect(() => onLimitsDirty?.(!!draft), [draft, onLimitsDirty]);
  const committed = useRef(false);
  const send = useSend();
  const { minimumOrder, maximumOrder, feePercent, fixedFee, ...rest } = d;
  const parsed = methodSchema.safeParse({
    ...rest,
    minimum: toMinor(minimumOrder),
    maximum: toMinor(maximumOrder),
    feeBasisPoints: toMinor(feePercent),
    feeFixed: toMinor(fixedFee),
  });
  const pick = (key: 'groups' | 'locations', options: { id: string; name: string }[]) => (
    <fieldset>
      <legend>
        {key === 'groups' ? 'Eligible customer groups' : 'Eligible fulfillment locations'}
      </legend>
      <p>Select none to allow all.</p>
      <div className="cu-line">
        {options.map((o) => (
          <label key={o.id} className="cu-check">
            <input
              type="checkbox"
              checked={d[key].includes(o.id)}
              onChange={(e) =>
                set({
                  ...d,
                  [key]: e.target.checked ? [...d[key], o.id] : d[key].filter((x) => x !== o.id),
                })
              }
            />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <form
      className="cu"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.success)
          send.mutate(
            { action: 'method', data: parsed.data },
            {
              onSuccess: (r) => {
                committed.current = !!onSaved;
                set(undefined);
                onSaved?.(r.id);
              },
            },
          );
      }}
    >
      {!limitsOnly && (
        <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      )}
      <Panel title={limitsOnly ? 'Cash on Delivery limits' : 'Method'}>
        {!limitsOnly && (
          <>
            <div className="cu-fields">
              {method.id ? null : (
                <Select
                  title="Type"
                  empty=""
                  value={d.type}
                  set={(type) => set({ ...d, type: type as MethodInput['type'] })}
                  options={paymentMethods.filter(
                    (t) => !['Wallet', 'Cash on Delivery'].includes(t),
                  )}
                />
              )}
            </div>
            <Fields
              data={d}
              set={set}
              keys={['name', 'code', 'icon', 'description', 'active']}
              choices={{ icon: icons }}
            />
          </>
        )}
        <Fields
          data={d}
          set={set}
          keys={['minimumOrder', 'maximumOrder', 'feePercent', 'fixedFee']}
        />
        <p>
          Order limits and fixed fees are in INR. Fees are recorded on the transaction and are not
          added to the customer total.
        </p>
        {pick('groups', config.groups)}
        {d.type === 'Cash on Delivery' && pick('locations', config.locations)}
      </Panel>
      {draft && !parsed.success && (
        <p role="alert">
          {parsed.error.issues[0].path.join('.') + ': ' + parsed.error.issues[0].message}
        </p>
      )}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button type="submit" disabled={!draft || !parsed.success || send.isPending}>
          {limitsOnly ? 'Save COD limits' : 'Save method'}
        </Button>
      </div>
    </form>
  );
}
