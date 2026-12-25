import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { cn } from '@/lib/utils';
import { brandsPath } from '../constants';
import type { Brand } from '../types';

export function BrandLogo({
  brand,
  className,
}: {
  brand: Pick<Brand, 'name' | 'logo'>;
  className?: string;
}) {
  const letters = brand.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
  return (
    <span className={cn('brand-logo', className)} aria-hidden="true">
      {brand.logo ? <img src={brand.logo} alt="" /> : letters || <Sparkles />}
    </span>
  );
}

export function BrandStatus({ brand }: { brand: Pick<Brand, 'active' | 'featured'> }) {
  return (
    <div className="brand-inline">
      <StatusBadge status={brand.active ? 'Active' : 'Inactive'} />
      {brand.featured && <StatusBadge status="Featured" />}
    </div>
  );
}

export function BrandName({ brand }: { brand: Pick<Brand, 'id' | 'name'> }) {
  return (
    <Link className="brand-link" to={brandsPath + '/' + brand.id}>
      {brand.name}
    </Link>
  );
}
