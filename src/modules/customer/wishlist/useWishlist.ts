import { ApiError } from '@/services/api/client';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCustomer } from '../stores/customer';
import {
  count,
  identity,
  optimistic,
  storageKey,
  type Command,
  type Reference,
  type Wishlist,
} from './model';
import { loadWishlist, updateWishlist } from './service';
const messages = {
  undo: 'Saved item restored',
  add: 'Saved to wishlist',
  remove: 'Removed from wishlist',
  clear: 'Wishlist cleared',
  replace: 'Saved option updated',
  merge: 'Guest items merged',
  share: 'Share link created',
  revoke: 'Sharing disabled',
  alerts: 'Preferences saved',
};
export function useWishlistSync(refreshAt?: number) {
  const client = useQueryClient();
  useEffect(() => {
    const refresh = () => {
      for (const prefix of ['customer-private', 'storefront'])
        void client.invalidateQueries({ queryKey: [prefix, 'wishlist'] });
    };
    const listener = (e: StorageEvent) => {
      if (!e.key || e.key === storageKey || e.key.startsWith('commerce-admin-')) refresh();
    };
    const device = window.matchMedia('(max-width:760px)');
    device.addEventListener('change', refresh);
    window.addEventListener('storage', listener);
    return () => {
      device.removeEventListener('change', refresh);
      window.removeEventListener('storage', listener);
    };
  }, [client]);
  useEffect(() => {
    if (!refreshAt) return;
    const timer = setTimeout(
      () => {
        void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'wishlist' });
      },
      Math.max(100, Math.min(2147483647, refreshAt - Date.now() + 100)),
    );
    return () => clearTimeout(timer);
  }, [client, refreshAt]);
}
export async function applyOptimistic(
  client: QueryClient,
  key: QueryKey,
  c: Command,
  active: () => boolean,
) {
  await client.cancelQueries({ queryKey: key });
  const previous = client.getQueryData<Wishlist>(key);
  if (!previous || !active()) return;
  client.setQueryData(key, optimistic(previous, c));
  return () => {
    if (active()) client.setQueryData(key, previous);
  };
}
export function useWishlistController() {
  const { session, initialized } = useCustomer(),
    client = useQueryClient();
  const token = session?.token;
  const key = [session ? 'customer-private' : 'storefront', 'wishlist', session?.id ?? 'guest'];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => loadWishlist(token, signal),
    enabled: initialized,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: true,
  });
  useWishlistSync(query.data?.refreshAt);
  const lock = useRef(false),
    attempt = useRef<string | undefined>(undefined);
  const active = () => useCustomer.getState().session?.token === token;
  const mutation = useMutation({
    mutationKey: key,
    gcTime: 0,
    mutationFn: (command: Command) => updateWishlist(command, token),
    onMutate: (c) => applyOptimistic(client, key, c, active),
    onError: (error, c, rollback) => {
      if (!active()) return;
      rollback?.();
      toast.error((c.type === 'merge' ? 'Guest items kept. ' : '') + error.message);
    },
    onSuccess: (data, c) => {
      if (!active()) return;
      client.setQueryData(key, data);
      toast.success(
        messages[c.type],
        c.type === 'remove' && c.ids.length === 1
          ? {
              duration: 6000,
              action: {
                label: 'Undo',
                onClick: () => {
                  if (!active() || lock.current) {
                    toast.error('Cannot undo while the wishlist is changing.');
                    return;
                  }
                  run({ type: 'undo', id: c.ids[0] });
                },
              },
            }
          : undefined,
      );
    },
    onSettled: async (_, error) => {
      try {
        if (active())
          await client.invalidateQueries({ queryKey: key, refetchType: error ? 'active' : 'none' });
        else await client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'wishlist' });
        await client.invalidateQueries({ queryKey: ['storefront', 'wishlist', 'shared'] });
      } finally {
        lock.current = false;
      }
    },
  });
  const { mutate, reset } = mutation;
  useEffect(() => {
    if (mutation.isSuccess || mutation.isError) reset();
  }, [mutation.isSuccess, mutation.isError, reset]);
  function run(c: Command) {
    if (lock.current || !query.data || !active()) return;
    lock.current = true;
    mutate(c);
  }
  useEffect(() => {
    if (!token) {
      attempt.current = undefined;
      return;
    }
    if (
      !query.data?.mergePending ||
      attempt.current === token ||
      lock.current ||
      mutation.isPending
    )
      return;
    attempt.current = token;
    lock.current = true;
    mutate({ type: 'merge' });
  }, [query.data?.mergePending, token, mutation.isPending, mutate]);
  const privateFailure = query.error instanceof ApiError && [401, 403].includes(query.error.status);
  const data = privateFailure ? undefined : query.data;
  const index = useMemo(() => new Map(data?.items.map((i) => [identity(i), i])), [data]);
  return {
    data,
    error: query.isError,
    retry: query.refetch,
    run,
    index,
    busy: mutation.isPending,
    pending: mutation.isPending ? mutation.variables : undefined,
  };
}
export const WishlistContext = createContext<ReturnType<typeof useWishlistController> | null>(null);
export const useWishlist = () => useContext(WishlistContext);
export const useWishlistCount = () => count(useWishlist()?.data);
export function useWishlistItem(ref: Reference) {
  const context = useWishlist(),
    saved = context?.index.get(identity(ref));
  const command = context?.pending;
  const loading =
    command?.type === 'add'
      ? identity(command) === identity(ref)
      : command?.type === 'remove' && !!saved && command.ids.includes(saved.id);
  return {
    saved,
    loading,
    disabled: !context?.data || context.busy,
    toggle: () =>
      context?.run(saved ? { type: 'remove', ids: [saved.id] } : { type: 'add', ...ref }),
  };
}
