import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest } from '@/services/api/client';

/**
 * Simulated background work. While the admin application is open, due schedules and new business
 * events are processed once a minute. Nothing runs when the browser is closed.
 */
export function useMockProcessor(enabled = true) {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const due = await apiRequest<{ id: string }>('/admin/notifications/scheduled/process-due', {
          method: 'POST',
          body: '{}',
        });
        const events = await apiRequest<{ id: string }>('/admin/notifications/events/process', {
          method: 'POST',
          body: '{}',
        }).catch(() => ({ id: '' }));
        // Only a run that did work needs fresh screens.
        if (!/^Processed 0 due/.test(due.id) || /[1-9]\d* (dispatched|scheduled)/.test(events.id))
          void client.invalidateQueries({ queryKey: ['admin', 'notifications'] });
      } catch {
        /* the next minute tries again */
      } finally {
        busy = false;
      }
    };
    const first = window.setTimeout(() => void tick(), 8000);
    const timer = window.setInterval(() => void tick(), 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [client, enabled]);
}
