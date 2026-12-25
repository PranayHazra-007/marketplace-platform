import { ArrowLeft, Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PageHeader } from './PageHeader';

export default function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <section className="surface coming-soon">
        <span className="page-state-icon">
          <Construction />
        </span>
        <h2>Coming soon</h2>
        <p>{title} will be available in a future release.</p>
        <Button variant="outline" asChild>
          <Link to="/admin/dashboard">
            <ArrowLeft /> Back to dashboard
          </Link>
        </Button>
      </section>
    </>
  );
}
