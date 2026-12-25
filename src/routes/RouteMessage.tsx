import { ArrowLeft, FileQuestion, ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '@/components/common/Brand';
import { Button } from '@/components/ui/button';

export default function RouteMessage({ code }: { code: 403 | 404 }) {
  const denied = code === 403;
  const Icon = denied ? ShieldX : FileQuestion;
  return (
    <main className="route-message">
      <Brand />
      <section className="surface coming-soon">
        <span className="page-state-icon">
          <Icon />
        </span>
        <p>Error {code}</p>
        <h1>{denied ? 'Access denied' : 'Page not found'}</h1>
        <p>
          {denied
            ? 'Your account does not have access to this page.'
            : 'The address may have changed or the page may have been removed.'}
        </p>
        <Button variant="outline" asChild>
          <Link to="/">
            <ArrowLeft /> Back to home
          </Link>
        </Button>
      </section>
    </main>
  );
}
