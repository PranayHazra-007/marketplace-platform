import { Page, Table } from '../../customers/shared/UI';
import { root, sources } from '../shared/domain';
import { paymentSource } from '../shared/service';
import { Go } from '../shared/UI';

export default function Reconciliation() {
  return (
    <Page
      title="Payment reconciliation"
      description="Compares internal records with simulated statements. It never changes a payment or posts a transaction."
      actions={
        <Go to="reconciliation/create" variant="default">
          New batch
        </Go>
      }
    >
      <Table
        resource="customers"
        source={{ ...paymentSource('reconciliation'), placeholder: 'Batch or source' }}
        filters={{
          from: 'date',
          to: 'date',
          source: sources,
          status: ['Draft', 'In Review', 'Completed'],
        }}
        to={(r) => root + 'reconciliation/' + r.id}
      />
    </Page>
  );
}
