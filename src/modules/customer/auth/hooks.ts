import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/services/api/client';
import { useCustomer } from '../stores/customer';
import { getProfile, token, ticketKey, storeTicket, flowKey, send } from './service';
import { safeDestination, challengePath, type CustomerAuthResponse } from './contracts';
export function useInitialize() {
  const { set, session } = useCustomer(),
    client = useQueryClient(),
    nav = useNavigate();
  useEffect(() => {
    let live = true,
      request = 0;
    async function check() {
      const value = token(),
        seq = ++request;
      if (!value) {
        set({ session: null, initialized: true });
        return;
      }
      try {
        const current = await getProfile(value);
        if (live && seq === request && token() === value)
          set({ session: current, initialized: true });
      } catch (error) {
        if (!live || seq !== request || token() !== value) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) storeTicket(null);
        client.removeQueries({ queryKey: ['customer-private'] });
        set({ session: null, initialized: true });
        if (error instanceof ApiError && error.status === 403)
          nav('/account-locked', { replace: true });
      }
    }
    const storage = (e: StorageEvent) => {
      if (
        !e.key ||
        [ticketKey, 'commerce-admin-customers-v1', 'storefront-mock-auth-v1'].includes(e.key)
      )
        void check();
    };
    void check();
    const interval = window.setInterval(check, 30000);
    window.addEventListener('storage', storage);
    window.addEventListener('focus', check);
    return () => {
      live = false;
      window.clearInterval(interval);
      window.removeEventListener('storage', storage);
      window.removeEventListener('focus', check);
    };
  }, [set, client, nav]);
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(
      () => {
        if (session.expires <= Date.now() && session.token === token()) {
          storeTicket(null);
          set({ session: null });
          client.removeQueries({ queryKey: ['customer-private'] });
          toast.info('Session expired. Sign in again.');
        }
      },
      Math.min(2147483647, Math.max(0, session.expires - Date.now())),
    );
    return () => window.clearTimeout(timer);
  }, [session, set, client]);
}
export function useLogout() {
  const { session, set } = useCustomer(),
    client = useQueryClient(),
    nav = useNavigate();
  return useMutation({
    mutationFn: async () => {
      if (session) await send('logout', { token: session.token });
    },
    onSettled: (_, error) => {
      storeTicket(null);
      sessionStorage.removeItem(flowKey);
      set({ session: null, initialized: true, cartCount: 0, wishlistCount: 0 });
      client.removeQueries({ queryKey: ['customer-private'] });
      nav('/', { replace: true });
      if (error) toast.error('Signed out locally. Session revocation could not be confirmed.');
      else toast.success('Signed out');
    },
  });
}
export function useAuthAction() {
  const [params] = useSearchParams(),
    nav = useNavigate(),
    client = useQueryClient(),
    set = useCustomer((s) => s.set);
  const [error, show] = useState('');
  const destination = safeDestination(params.get('next')),
    suffix = '?next=' + encodeURIComponent(destination);
  async function submit(job: () => Promise<CustomerAuthResponse>, message = '') {
    show('');
    try {
      const result = await job();
      void client.invalidateQueries({ queryKey: ['admin', 'customers'] });
      void client.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      if (message) toast.success(message);
      if ('challenge' in result) {
        sessionStorage.setItem(flowKey, JSON.stringify(result.challenge));
        nav(challengePath(result.challenge) + suffix, {
          replace: true,
          state: { id: result.challenge.id },
        });
        return;
      }
      sessionStorage.removeItem(flowKey);
      if ('session' in result) {
        storeTicket(result.session);
        set({ session: result.session, initialized: true });
        toast.success('Signed in');
        nav(destination, { replace: true });
      } else nav('/login' + suffix, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) nav('/account-locked', { replace: true });
      else
        show(
          e instanceof ApiError && e.status < 500
            ? e.message
            : 'Unable to connect. Please try again.',
        );
    }
  }
  return { error, submit, suffix };
}
