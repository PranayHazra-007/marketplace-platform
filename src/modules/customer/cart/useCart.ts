import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/services/api/client';
import { useCustomer } from '../stores/customer';
import { count, key, type Cart, type Command } from './model';
import { loadCart, updateCart } from './service';
export function optimistic(cart: Cart, c: Command): Cart {
  if (c.type === 'add')
    return {
      ...cart,
      items: cart.items.map((i) =>
        i.productId === c.productId &&
        i.variantId === c.variantId &&
        !i.issue &&
        i.quantity + c.quantity <= i.limit
          ? { ...i, quantity: i.quantity + c.quantity }
          : i,
      ),
    };
  if (c.type === 'remove')
    return { ...cart, items: cart.items.filter((i) => !c.ids.includes(i.id)) };
  if (c.type === 'clear') return { ...cart, items: [] };
  if (c.type === 'select')
    return {
      ...cart,
      items: cart.items.map((i) => (c.ids.includes(i.id) ? { ...i, selected: c.selected } : i)),
    };
  if (c.type === 'save') {
    const item = cart.items.find((i) => i.id === c.id);
    if (
      item &&
      !cart.saved.some(
        (i) =>
          i.productId === item.productId &&
          i.variantId === item.variantId &&
          i.seller === item.seller,
      )
    )
      return {
        ...cart,
        items: cart.items.filter((i) => i.id !== c.id),
        saved: [...cart.saved, { ...item, selected: false }],
      };
  }
  if (c.type === 'edit' && c.quantity !== undefined)
    return {
      ...cart,
      items: cart.items.map((i) => (i.id === c.id ? { ...i, quantity: c.quantity! } : i)),
    };
  return cart;
}
export function useCartController() {
  const { session, initialized } = useCustomer(),
    client = useQueryClient(),
    token = session?.token;
  const queryKey = [session ? 'customer-private' : 'storefront', 'cart', session?.id ?? 'guest'];
  const q = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadCart(token, signal),
    enabled: initialized,
    gcTime: 0,
    retry: 1,
  });
  const lock = useRef(false),
    attempt = useRef<string | undefined>(undefined);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  const active = () => useCustomer.getState().session?.token === token;
  const data = q.error instanceof ApiError && q.error.status === 401 ? undefined : q.data;
  async function run(command: Command) {
    if (lock.current || !data || !active()) return false;
    lock.current = true;
    setBusy(true);
    setFailure('');
    await client.cancelQueries({ queryKey });
    const previous = client.getQueryData<Cart>(queryKey);
    if (previous && active()) client.setQueryData(queryKey, optimistic(previous, command));
    try {
      const next = await updateCart(command, token);
      if (!active()) return false;
      client.setQueryData(queryKey, next);
      if (command.type === 'add' || command.type === 'restore') toast.success('Added to cart');
      if (command.type === 'merge') toast.success('Guest cart merged');
      return true;
    } catch (e) {
      if (active()) {
        if (previous) client.setQueryData(queryKey, previous);
        const message = e instanceof Error ? e.message : 'Cart update failed.';
        setFailure(message);
        toast.error(message);
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      if (!active()) void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'cart' });
    }
  }
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    if (!token) {
      attempt.current = undefined;
      setFailure('');
      return;
    }
    if (!data?.mergePending || attempt.current === token || busy) return;
    attempt.current = token;
    void runRef.current({ type: 'merge' });
  }, [token, data?.mergePending, busy]);
  useEffect(() => {
    const refresh = () => {
      void client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'cart' });
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === key || e.key.startsWith('commerce-admin-')) refresh();
    };
    const device = window.matchMedia('(max-width:760px)');
    device.addEventListener('change', refresh);
    window.addEventListener('storage', onStorage);
    const timer = data?.refreshAt
      ? setTimeout(refresh, Math.min(2147483647, Math.max(100, data.refreshAt - Date.now() + 50)))
      : undefined;
    return () => {
      clearTimeout(timer);
      device.removeEventListener('change', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [client, data?.refreshAt]);
  return { data, busy, error: q.isError, retry: q.refetch, run, failure };
}
export const CartContext = createContext<ReturnType<typeof useCartController> | null>(null);
export const useCart = () => useContext(CartContext);
export const useCartCount = () => count(useCart()?.data);
