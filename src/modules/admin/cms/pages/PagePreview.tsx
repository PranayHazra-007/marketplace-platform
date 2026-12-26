import { useParams } from 'react-router-dom';
import { Page } from '../../customers/shared/UI';
import { PreviewPanel } from '../shared/components/PreviewPanel';
import { Go } from '../shared/components/Go';

export default function PagePreview() {
  const { id = '' } = useParams();
  return (
    <Page
      title="Page preview"
      description="Draft and published versions resolve through the same renderer as the storefront."
      actions={<Go to={'pages/' + id}>Back to page</Go>}
    >
      <PreviewPanel id={id} />
    </Page>
  );
}
