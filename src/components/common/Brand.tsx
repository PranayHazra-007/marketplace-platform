import { Layers3 } from 'lucide-react';
import { env } from '@/config/env';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Layers3 aria-hidden="true" />
      </span>
      {!compact && <span>{env.appName}</span>}
    </div>
  );
}
