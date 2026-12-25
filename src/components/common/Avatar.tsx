import { cn } from '@/lib/utils';

export function Avatar({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('');
  return (
    <span className={cn('avatar', className)} aria-hidden="true">
      {src ? <img src={src} alt="" /> : initials || 'SA'}
    </span>
  );
}
