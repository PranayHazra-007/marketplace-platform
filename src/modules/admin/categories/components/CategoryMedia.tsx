import { Apple, Dumbbell, Folder, House, MonitorSmartphone, Shirt, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CategoryIcon } from '../types';

const icons = {
  folder: Folder,
  devices: MonitorSmartphone,
  shirt: Shirt,
  home: House,
  beauty: Sparkles,
  sport: Dumbbell,
  grocery: Apple,
};

export function CategoryMedia({
  icon,
  image,
  className,
}: {
  icon: CategoryIcon;
  image?: string | null;
  className?: string;
}) {
  const Icon = icons[icon];
  return (
    <span className={cn('category-media', className)} aria-hidden="true">
      {image ? <img src={image} alt="" loading="lazy" /> : <Icon />}
    </span>
  );
}
