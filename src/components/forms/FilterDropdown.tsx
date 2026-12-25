import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function FilterDropdown({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <div className={cn('select-field', className)}>
      <select {...props}>{children}</select>
      <ChevronDown aria-hidden="true" />
    </div>
  );
}
