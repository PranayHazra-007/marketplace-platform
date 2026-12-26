import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth';
import { useAccessStore } from '@/shared/access-control/hooks/store';
import { demoSignIn, signIn, signOut } from '../services/auth';
import type { LoginCredentials } from '../types';

export function useLogin() {
  const setUser = useAuthStore((state) => state.setUser);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginCredentials | { demoUserId: string }) =>
      'demoUserId' in input ? demoSignIn(input.demoUserId) : signIn(input),
    onSuccess: (user) => {
      // Nothing from a previous identity may survive.
      useAccessStore.setState({ me: null });
      client.removeQueries({ queryKey: ['admin'] });
      client.removeQueries({ queryKey: ['access'] });
      setUser(user);
      toast.success('Signed in successfully');
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useLogout() {
  const setUser = useAuthStore((state) => state.setUser);
  const client = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      setUser(null);
      useAccessStore.setState({ me: null });
      client.removeQueries({ queryKey: ['admin'] });
      client.removeQueries({ queryKey: ['access'] });
      toast.success('Signed out successfully');
    },
    onError: (error) => toast.error(error.message),
  });
}
