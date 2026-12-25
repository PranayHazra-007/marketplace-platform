import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  children,
  meta,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {(children || meta) && (
        <div className="page-controls">
          {meta}
          {children}
        </div>
      )}
    </div>
  );
}
