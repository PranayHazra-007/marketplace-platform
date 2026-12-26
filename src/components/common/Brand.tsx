import { Layers3 } from 'lucide-react';
import { env } from '@/config/env';
import { useSettings } from '@/layouts/admin/components/PlatformEffects';
import { usePreferences } from '@/stores/preferences';

export function Brand({ compact = false }: { compact?: boolean }) {
  const saved = useSettings('general');
  const dark = usePreferences((s) => s.theme === 'dark');
  const logo = String((dark && saved.logoDark) || saved.logo);
  return (
    <div className="brand">
      <span className="brand-mark">
        {logo ? <img src={logo} alt="" width={20} height={20} /> : <Layers3 aria-hidden="true" />}
      </span>
      {!compact && <span>{String(saved.platformName) === 'Commerce Admin' ? env.appName : String(saved.platformName)}</span>}
    </div>
  );
}
