import { useParams } from 'react-router-dom';
import { Page, Wait } from '../../customers/shared/UI';
import { useRecord } from '../shared/service';
import { Go, History, Summary } from '../shared/UI';
import { PickupPanel } from './PickupPanel';

export default function PickupDetails() {
  const { id = '' } = useParams();
  const q = useRecord('reverse-pickups', id);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Page
      title={id}
      description={'Reverse pickup for ' + d.request.id}
      actions={<Go to="reverse-pickups">All reverse pickups</Go>}
    >
      <PickupPanel detail={d} only={id} />
      <Summary r={d.request} estimate={d.estimate} />
      <History rows={d.activity.filter((a) => a.reference === id)} />
    </Page>
  );
}
