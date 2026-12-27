import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useCustomer } from '../stores/customer';
import { keepPointer, startSession } from './service';
import type { Intent } from './model';
export function useStartCheckout() {
  const nav = useNavigate(),
    session = useCustomer((s) => s.session),
    lock = useRef(false),
    [starting, set] = useState(false);
  async function start(intent: Intent) {
    if (lock.current) return;
    lock.current = true;
    set(true);
    try {
      const view = await startSession(intent, session?.token);
      if (useCustomer.getState().session?.token !== session?.token) return;
      keepPointer({ id: view.id, mode: view.mode, owner: session?.id });
      nav('/checkout?mode=' + view.mode);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start checkout.');
    } finally {
      lock.current = false;
      set(false);
    }
  }
  return { start, starting };
}
