import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AccessOptions } from '@/mocks/data/access-query';
import { get, send } from '../services/access';

const key = ['admin', 'access'];
export const useAccessData = <T>(path: string, enabled = true) =>
  useQuery({ queryKey: [...key, path], queryFn: () => get<T>(path), enabled, staleTime: 0 });
export const useOptions = () => useAccessData<AccessOptions>('access/options');

type Call = { method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; path: string; body?: object; done?: string };

export function useSend<T = { id: string }>() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: Call) => send<T>(method, path, body),
    onSuccess: (_, { done }) => {
      if (done) toast.success(done);
      void client.invalidateQueries({ queryKey: ['admin'] });
      void client.invalidateQueries({ queryKey: ['access', 'me'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
