import { ChevronRight, LayoutGrid } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getAdminPage } from '@/config/admin-navigation';

export function Breadcrumb() {
  const { pathname } = useLocation();
  const page = getAdminPage(pathname);
  return (
    <nav aria-label="Breadcrumb" className="breadcrumb">
      <Link to="/admin/dashboard" aria-label="Admin dashboard">
        <LayoutGrid />
        <span>Admin</span>
      </Link>
      {page && (
        <>
          <ChevronRight aria-hidden="true" />
          <span className="breadcrumb-group">{page.group}</span>
          <ChevronRight className="breadcrumb-group" aria-hidden="true" />
          {page.parent && (
            <>
              <Link className="breadcrumb-group" to={page.parent.path}>
                {page.parent.label}
              </Link>
              <ChevronRight className="breadcrumb-group" aria-hidden="true" />
            </>
          )}
          {page.section && (
            <>
              <Link className="breadcrumb-group" to={page.section.path}>
                {page.section.label}
              </Link>
              <ChevronRight className="breadcrumb-group" aria-hidden="true" />
            </>
          )}
          <span aria-current="page">{page.label}</span>
        </>
      )}
    </nav>
  );
}
