import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { UserDetail } from '@/mocks/data/access-query';
import { Page, Wait } from '../../../customers/shared/UI';
import { UserAccess } from '../../components/UserAccess';
import { useAccessData } from '../../hooks/use-access';

export default function UserAssignments() {
  const { userId = '' } = useParams();
  const query = useAccessData<UserDetail>('users/' + userId);
  if (!query.data) return <Wait query={query} />;
  return (
    <Page
      title={query.data.user.name}
      description={query.data.user.email}
      actions={
        <Button variant="outline" asChild>
          <Link to={'/admin/admin-users/' + userId}>Profile</Link>
        </Button>
      }
    >
      <UserAccess userId={userId} />
    </Page>
  );
}
