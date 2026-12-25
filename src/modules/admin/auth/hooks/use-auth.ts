import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth';
import { signIn, signOut } from '../services/auth';

export function useLogin() {
  const setUser = useAuthStore((state) => state.setUser);
  return useMutation({
    mutationFn: signIn,
    onSuccess: (user) => {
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
      client.removeQueries({ queryKey: ['admin'] });
      toast.success('Signed out successfully');
    },
    onError: (error) => toast.error(error.message),
  });
}
