import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Command, Section } from '../schemas';
import {
  loadConfig,
  loadDetail,
  loadList,
  searchRecipients,
  send,
} from '../services/notifications';
import type { Filters, RecipientHit } from '../types/api';
import type { RecipientType } from '../types';

export const key = ['admin', 'notifications'];
export const useList = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadList(section, filters),
    placeholderData: keepPreviousData,
  });
export const useConfig = () => useQuery({ queryKey: [...key, 'config'], queryFn: loadConfig });
type Details = { [K in keyof typeof loadDetail]: Awaited<ReturnType<(typeof loadDetail)[K]>> };
export const useDetail = <K extends keyof Details>(kind: K, id: string) =>
  useQuery<Details[K]>({
    queryKey: [...key, 'detail', kind, id],
    queryFn: () => loadDetail[kind](id) as Promise<Details[K]>,
    enabled: !!id,
    retry: false,
  });
export const useRecipients = (type: RecipientType, search: string) =>
  useQuery<RecipientHit[]>({
    queryKey: [...key, 'recipients', type, search],
    queryFn: () => searchRecipients(type, search),
    placeholderData: keepPreviousData,
  });
/** Every command refreshes all notification screens and the places where notifications show. */
export function useSend(message = 'Notification records updated') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (c: Command) => send(c),
    onSuccess: (r) => {
      toast.success(/[a-z ]{8,}/.test(r.id) && r.id.includes(' ') ? r.id : message);
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error) => toast.error(error.message),
  });
}
