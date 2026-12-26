import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Options } from '@/mocks/data/support-query';
import type { Filters } from '../../customers/shared/contracts';
import { get, loadTable, send } from '../services/support';

const key = ['admin', 'support'];
export const useSupport = <T>(path: string, filters?: Filters, enabled = true) =>
  useQuery({
    queryKey: [...key, path, filters ?? {}],
    queryFn: () => get<T>(path, filters),
    placeholderData: keepPreviousData,
    enabled,
  });
export const useOptions = () => useSupport<Options>('options');

/** The data source of the shared table. */
export const source = (name: string, path: string, placeholder: string, fixed: Filters = {}) => ({
  scope: 'support',
  key: name,
  placeholder,
  load: loadTable(path, fixed),
});

export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      toast.success('Support records updated');
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
