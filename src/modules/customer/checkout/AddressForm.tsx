import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addressFields, addressInput, type AddressInput, type SavedAddress } from './model';

export function AddressText({ value }: { value: AddressInput }) {
  return (
    <address>
      <strong>{value.recipient}</strong>
      <span>{[value.line1, value.line2, value.landmark].filter(Boolean).join(', ')}</span>
      <span>
        {value.city}, {value.state} {value.pin}, {value.country}
      </span>
      <span>{value.phone}</span>
    </address>
  );
}
export function AddressForm({
  initial,
  save,
  busy,
  defaults = false,
}: {
  initial?: AddressInput;
  save: (a: AddressInput) => void;
  busy: boolean;
  defaults?: boolean;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddressInput>({
    resolver: zodResolver(addressInput),
    defaultValues: initial ?? addressFields,
  });
  const fields = [
    ['recipient', 'Full name', 'name'],
    ['phone', 'Mobile number', 'tel'],
    ['label', 'Address label', 'off'],
    ['line1', 'House or flat and street', 'address-line1'],
    ['line2', 'Building or locality (optional)', 'address-line2'],
    ['landmark', 'Landmark (optional)', 'off'],
    ['city', 'City', 'address-level2'],
    ['district', 'District', 'off'],
    ['state', 'State', 'address-level1'],
    ['pin', 'PIN code', 'postal-code'],
  ] as const;
  return (
    <form className="co-stack" onSubmit={handleSubmit(save)}>
      <div className="co-fields">
        {fields.map(([name, label, autoComplete]) => (
          <label key={name}>
            {label}
            <input
              {...register(name)}
              autoComplete={autoComplete}
              aria-invalid={!!errors[name]}
              inputMode={name === 'phone' ? 'tel' : name === 'pin' ? 'numeric' : undefined}
            />
            {errors[name] && <small role="alert">{errors[name]?.message}</small>}
          </label>
        ))}
        <label>
          Type
          <select {...register('type')}>
            <option>Home</option>
            <option value="Work">Office</option>
            <option>Other</option>
          </select>
        </label>
        <label>
          Country
          <select {...register('country')}>
            <option>India</option>
          </select>
        </label>
      </div>
      {defaults && (
        <div className="co-row">
          <label>
            <input type="checkbox" {...register('defaultShipping')} />
            Default shipping
          </label>
          <label>
            <input type="checkbox" {...register('defaultBilling')} />
            Default billing
          </label>
        </div>
      )}
      <button className="sf-button" disabled={busy}>
        {busy ? 'Saving?' : 'Use this address'}
      </button>
    </form>
  );
}
export function AddressPicker({
  addresses,
  value,
  select,
  save,
  remove,
  busy,
}: {
  addresses: SavedAddress[];
  value?: AddressInput;
  select: (a: AddressInput) => void;
  save?: (a: AddressInput, id?: string) => Promise<boolean>;
  remove?: (id: string) => void;
  busy: boolean;
}) {
  const [editing, edit] = useState<SavedAddress | null>(null),
    [creating, create] = useState(false),
    [persist, setPersist] = useState(false);
  return (
    <div className="co-stack">
      {addresses.length > 0 && (
        <ul className="co-addresses">
          {addresses.map((a) => (
            <li key={a.id}>
              <strong>
                {a.label} {a.defaultShipping ? '? Shipping default' : ''}{' '}
                {a.defaultBilling ? '? Billing default' : ''}
              </strong>
              <AddressText value={a} />
              <div className="co-row">
                <button disabled={busy} onClick={() => select(a)}>
                  Select
                </button>
                {save && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      edit(a);
                      create(false);
                    }}
                  >
                    Edit
                  </button>
                )}
                {remove && (
                  <button
                    disabled={busy || a.defaultShipping || a.defaultBilling}
                    title={
                      a.defaultShipping || a.defaultBilling
                        ? 'Clear defaults before deleting'
                        : undefined
                    }
                    onClick={() => remove(a.id)}
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {value && (
        <div className="co-selected">
          <small>Selected address</small>
          <AddressText value={value} />
        </div>
      )}
      <button
        className="co-link"
        onClick={() => {
          create(!creating);
          edit(null);
          setPersist(false);
        }}
      >
        {creating ? 'Cancel new address' : 'Enter a new address'}
      </button>
      {(editing || creating || (!addresses.length && !value)) && (
        <>
          {save && !editing && (
            <label>
              <input
                type="checkbox"
                checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
              />{' '}
              Save to my address book
            </label>
          )}
          <AddressForm
            key={editing?.id ?? 'new'}
            initial={editing ?? undefined}
            busy={busy}
            defaults={!!(editing || persist)}
            save={async (a) => {
              if (save && (editing || persist) && !(await save(a, editing?.id))) return;
              select(a);
              edit(null);
              create(false);
            }}
          />
        </>
      )}
    </div>
  );
}
