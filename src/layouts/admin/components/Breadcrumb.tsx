import { ChevronRight, LayoutGrid } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { adminPages } from '@/config/admin-navigation';

export function Breadcrumb() {
  const { pathname } = useLocation();
  const page = adminPages.find((entry) => entry.path === pathname);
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
          <span aria-current="page">{page.label}</span>
        </>
      )}
    </nav>
  );
}
