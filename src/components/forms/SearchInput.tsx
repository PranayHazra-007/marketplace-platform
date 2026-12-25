import { Search } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function SearchInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <label className={cn('search-field', className)}>
      <Search aria-hidden="true" />
      <input type="search" {...props} />
    </label>
  );
}
