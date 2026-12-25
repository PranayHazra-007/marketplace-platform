import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link, useBlocker, useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { attributesPath } from '../constants';

const tabs = [
  ['Attributes', ''],
  ['Attribute groups', '/groups'],
  ['Attribute values', '?view=values'],
  ['Category mapping', '/category-mapping'],
  ['Variant configuration', '/variant-configuration'],
] as const;

export function AttributePage({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { pathname, search } = useLocation();
  const current = pathname.includes('/category-mapping')
    ? '/category-mapping'
    : pathname.includes('/variant-configuration')
      ? '/variant-configuration'
      : pathname.includes('/groups')
        ? '/groups'
        : pathname.endsWith('/values') || new URLSearchParams(search).get('view') === 'values'
          ? '?view=values'
          : '';
  return (
    <div className="attributes-page">
      <PageHeader title={title} description={description}>
        {actions}
      </PageHeader>
      <nav className="surface attribute-tabs" aria-label="Attribute management">
        {tabs.map(([label, path]) => (
          <Link
            key={path}
            to={attributesPath + path}
            aria-current={path === current ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

export function Section({
  title,
  children,
  className = '',
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'surface attribute-section ' + className}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Field({
  id,
  label,
  children,
  error,
  wide,
}: {
  id: string;
  label: string;
  children: ReactNode;
  error?: string;
  wide?: boolean;
}) {
  return (
    <div className={'form-field' + (wide ? ' attribute-wide' : '')}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <small id={id + '-error'} role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

export function ConfirmAction({
  title,
  description,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  title: string;
  description?: string;
  pending: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <DialogPanel
      title={title}
      description={description}
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      {error && (
        <p className="form-error attribute-dialog-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="outline" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="destructive" disabled={pending} onClick={onConfirm}>
          {pending ? 'Applying…' : 'Confirm'}
        </Button>
      </div>
    </DialogPanel>
  );
}

export function UnsavedWarning({
  dirty,
  pending = false,
  committed,
}: {
  dirty: boolean;
  pending?: boolean;
  committed: React.RefObject<boolean>;
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !committed.current &&
      (dirty || pending) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useEffect(() => {
    if (!dirty && !pending) return;
    const prevent = (event: BeforeUnloadEvent) => {
      if (!committed.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty, pending, committed]);
  return (
    <DialogPanel
      title="Leave this page?"
      description={pending ? 'A save is in progress.' : 'Your unsaved changes will be discarded.'}
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open && blocker.state === 'blocked') blocker.reset();
      }}
    >
      <div className="dialog-actions">
        <Button
          variant="outline"
          onClick={() => {
            if (blocker.state === 'blocked') blocker.reset();
          }}
        >
          Keep editing
        </Button>
        <Button
          variant="destructive"
          disabled={pending}
          onClick={() => {
            if (blocker.state === 'blocked') blocker.proceed();
          }}
        >
          Discard changes
        </Button>
      </div>
    </DialogPanel>
  );
}

export function AttributePagination({
  page,
  pageSize,
  total,
  onPage,
  onSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
}) {
  return (
    <div className="table-pagination">
      <span aria-live="polite">
        {total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} of {total}{' '}
        attributes
      </span>
      <div>
        <FilterDropdown
          aria-label="Attributes per page"
          value={pageSize}
          onChange={(event) => onSize(Number(event.target.value))}
        >
          {[5, 10, 25].map((size) => (
            <option key={size} value={size}>
              {size} per page
            </option>
          ))}
        </FilterDropdown>
        <Button
          size="icon"
          variant="outline"
          aria-label="Previous attribute page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Next attribute page"
          disabled={page * pageSize >= total}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
