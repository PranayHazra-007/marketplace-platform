import { apiRequest } from '@/services/api/client';
import { useQuery, useQueryClient, useMutation, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { paths, type Config, type Detail, type Result, type Query } from './contracts';
import type { Command, Address } from './domain';
const base = '/admin/';
const read = <T>(path: string) => apiRequest<T>(base + path);
export function request(q: Query) {
  return q.preview
    ? apiRequest<Result>(base + 'customer-segments/preview', {
        method: 'POST',
        body: JSON.stringify(q),
      })
    : read<Result>(q.resource + '?' + new URLSearchParams(q.filters));
}
export function send(cmd: Command) {
  let path = paths[cmd.action],
    method = 'POST';
  if (
    cmd.action === 'adjust' ||
    (cmd.action === 'status' && ['Suspended', 'Blocked', 'Closed'].includes(cmd.data.status)) ||
    (cmd.action === 'address' && !cmd.data.id) ||
    (cmd.action === 'note' && !cmd.noteId)
  ) {
    const endpoint =
      cmd.action === 'adjust'
        ? cmd.id + (cmd.data.ledger === 'Wallet' ? '/wallet/adjustments' : '/reward-adjustments')
        : cmd.action === 'note'
          ? cmd.id + '/notes'
          : cmd.action === 'address'
            ? cmd.data.customerId + '/addresses'
            : cmd.id +
              '/' +
              (cmd.data.status === 'Suspended'
                ? 'suspend'
                : cmd.data.status === 'Blocked'
                  ? 'block'
                  : 'close');
    return apiRequest<{ id: string }>(base + 'customers/' + endpoint, {
      method,
      body: JSON.stringify(cmd.action === 'note' ? cmd : cmd.data),
    });
  }
  if (cmd.action.startsWith('delete') && 'id' in cmd) {
    method = 'DELETE';
    path += '/' + cmd.id;
  } else if (cmd.action === 'settings') method = 'PATCH';
  else if (cmd.action === 'profile' && cmd.id) {
    method = 'PATCH';
    path += '/' + cmd.id;
  } else if (
    (cmd.action === 'group' ||
      cmd.action === 'segment' ||
      cmd.action === 'tier' ||
      cmd.action === 'address') &&
    cmd.data.id
  ) {
    method = 'PATCH';
    path += '/' + cmd.data.id;
  }
  return apiRequest<{ id: string }>(base + path, { method, body: JSON.stringify(cmd) });
}
const key = ['admin', 'customers'];
export function useConfig() {
  return useQuery({
    queryKey: [...key, 'config'],
    queryFn: () => read<Config>('customer-settings'),
  });
}
export function useCustomer(id = '') {
  return useQuery({
    queryKey: [...key, 'profile', id],
    queryFn: () => read<Detail>('customers/' + id),
    enabled: !!id,
  });
}
export function useAddress(id = '') {
  return useQuery({
    queryKey: [...key, 'address', id],
    queryFn: () => read<Address>('customer-addresses/' + id),
    enabled: !!id,
  });
}
export function useRows(q: Query) {
  return useQuery({
    queryKey: [...key, q],
    queryFn: () => request(q),
    placeholderData: keepPreviousData,
  });
}
export function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: async () => {
      toast.success('Customer records updated');
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });
}
