import { useEditor } from '../shared/use-editor';
import { useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Fields, Page, Table, Panel, Wait, Go, Select } from '../shared/UI';
import { useAddress, useCustomer, useRows, useSave } from '../shared/service';
import { emptyAddress, root, addressSchema, type Address } from '../shared/domain';
export function AddressFields({
  value,
  set,
}: {
  value: typeof emptyAddress;
  set: (v: typeof emptyAddress) => void;
}) {
  return (
    <Fields
      data={value}
      set={set}
      keys={[
        'label',
        'type',
        'recipient',
        'phone',
        'line1',
        'line2',
        'landmark',
        'city',
        'district',
        'state',
        'pin',
        'country',
        'shipping',
        'billing',
        'defaultShipping',
        'defaultBilling',
        'active',
      ]}
      choices={{
        type: ['Home', 'Work', 'Other'],
        country: ['India', 'United States', 'United Kingdom'],
      }}
    />
  );
}
function Edit({ initial }: { initial: typeof emptyAddress }) {
  const [a, set] = useState(initial),
    [error, fail] = useState(''),
    [search, find] = useState('');
  const customers = useRows({ resource: 'customers', filters: { search } }),
    owner = useCustomer(a.customerId);
  const editor = useEditor(JSON.stringify(a) !== JSON.stringify(initial));
  return (
    <Page
      title={a.id ? 'Address details' : 'Add address'}
      actions={<Go to="addresses">All addresses</Go>}
    >
      {editor.warning}
      <Panel title={owner.data?.person.name ?? 'Choose customer'}>
        {!a.id && (
          <>
            <label>
              Find customer
              <input type="search" value={search} onChange={(e) => find(e.target.value)} />
            </label>
            <Select
              title="Customer"
              empty="Choose customer"
              options={[
                ...(owner.data && !customers.data?.rows.some((r) => r.id === owner.data.person.id)
                  ? [{ id: a.customerId, name: owner.data.person.name }]
                  : []),
                ...(customers.data?.rows ?? []).map((r) => ({
                  id: r.id,
                  name: r.values.Customer + ' · ' + r.values.Code,
                })),
              ]}
              set={(customerId) => set({ ...a, customerId })}
              value={a.customerId}
            />
          </>
        )}
        <AddressFields value={a} set={set} />
        {error && <p role="alert">{error}</p>}
        <Button permission="customers.update"
          disabled={!a.customerId || editor.pending}
          onClick={() => {
            const v = addressSchema.safeParse(a);
            if (!v.success)
              return fail(v.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', '));
            editor.submit({ action: 'address', data: a }, 'addresses?updated=');
          }}
        >
          Save address
        </Button>
      </Panel>
    </Page>
  );
}
export default function Addresses() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    customerId = params.get('customerId') || '',
    q = useAddress(id === 'create' ? '' : id),
    save = useSave(),
    nav = useNavigate();
  if (id === 'create')
    return (
      <Edit
        key={id}
        initial={{ ...emptyAddress, customerId, defaultBilling: false, defaultShipping: false }}
      />
    );
  if (id)
    return q.data ? (
      <Edit
        key={id}
        initial={{
          ...q.data,
          ...Object.fromEntries(
            ['defaultShipping', 'defaultBilling', 'active']
              .filter((k) => params.has(k))
              .map((k) => [k, params.get(k) === 'true']),
          ),
        }}
      />
    ) : (
      <Wait query={q} />
    );
  function change(id: string, patch: Partial<Address>) {
    nav(
      root +
        'addresses/' +
        id +
        '?' +
        new URLSearchParams(Object.entries(patch).map(([k, v]) => [k, String(v)])),
    );
  }
  return (
    <Page
      title="Customer addresses"
      description="Manage shipping and billing defaults independently."
      actions={
        <>
          <Go to={'addresses/create?customerId=' + customerId}>Add address</Go>
          {customerId && <Go to="addresses">All addresses</Go>}
        </>
      }
    >
      <Table
        resource="customer-addresses"
        fixed={{ customerId }}
        filters={{
          customer: 'search',
          addressCity: 'options',
          addressState: 'options',
          type: ['Work', 'Home', 'Other'],
          default: ['Shipping', 'Billing'],
          active: [
            { id: 'true', name: 'Active' },
            { id: 'false', name: 'Inactive' },
          ],
        }}
        to={(r) => 'addresses/' + r.id}
        actions={(r) => ({
          'Customer profile': 'list/' + r.customerId,
          'Edit address': 'addresses/' + r.id,
          'Default shipping':
            r.values.Status === 'Active' &&
            r.values.Shipping === 'Eligible' &&
            (() => change(r.id, { defaultShipping: true })),
          'Default billing':
            r.values.Status === 'Active' &&
            r.values.Billing === 'Eligible' &&
            (() => change(r.id, { defaultBilling: true })),
          Archive:
            r.values.Status === 'Active' &&
            (() => change(r.id, { active: false, defaultShipping: false, defaultBilling: false })),
          Delete: () => {
            if (confirm('Delete this unused address?'))
              save.mutate({ action: 'deleteAddress', id: r.id });
          },
        })}
      />
    </Page>
  );
}
