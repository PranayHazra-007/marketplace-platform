import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Theme = 'light' | 'dark';
type Preferences = {
  theme: Theme;
  sidebarCollapsed: boolean;
  brandView: 'table' | 'grid';
  setBrandView: (view: 'table' | 'grid') => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
};

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: 'light',
      sidebarCollapsed: false,
      brandView: 'table',
      setBrandView: (brandView) => set({ brandView }),
      toggleTheme: () => set(({ theme }) => ({ theme: theme === 'light' ? 'dark' : 'light' })),
      toggleSidebar: () => set(({ sidebarCollapsed }) => ({ sidebarCollapsed: !sidebarCollapsed })),
    }),
    { name: 'commerce-admin-preferences' },
  ),
);
