import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AdminUser } from '@/modules/admin/auth/types';

type AuthState = {
  user: AdminUser | null;
  setUser: (user: AdminUser | null) => void;
};

export const useAuthStore = create<AuthState>()(
  persist((set) => ({ user: null, setUser: (user) => set({ user }) }), {
    name: 'commerce-admin-demo-session',
    storage: createJSONStorage(() => localStorage),
    partialize: ({ user }) => ({ user }),
  }),
);
