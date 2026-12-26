import { useNavigate, useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { root, type MethodInput } from '../shared/domain';
import { usePaymentConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { MethodForm } from './MethodForm';

const blank: MethodInput = {
  id: '',
  name: '',
  code: '',
  type: 'UPI',
  description: '',
  icon: 'Phone',
  currency: 'INR',
  minimum: 0,
  maximum: 100_000_000,
  feeBasisPoints: 0,
  feeFixed: 0,
  groups: [],
  locations: [],
  order: 99,
  active: true,
};
export default function MethodEditor() {
  const { id } = useParams();
  const q = usePaymentConfig();
  const nav = useNavigate();
  if (!q.data) return <Wait query={q} />;
  const method = id ? q.data.methods.find((m) => m.id === id) : blank;
  if (!method)
    return (
      <Page title="Payment method not found">
        <Go to="methods">Payment methods</Go>
      </Page>
    );
  return (
    <Page
      title={id ? 'Edit ' + method.name : 'Add payment method'}
      description="Never store gateway keys or payment credentials here."
      actions={<Go to="methods">Cancel</Go>}
    >
      <MethodForm
        method={method}
        config={q.data}
        onSaved={(saved) => nav(root + 'methods/' + saved, { replace: true })}
      />
    </Page>
  );
}
