import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Theme = 'light' | 'dark';
type Preferences = {
  theme: Theme;
  sidebarCollapsed: boolean;
  brandView: 'table' | 'grid';
  productView: 'table' | 'grid';
  setBrandView: (view: 'table' | 'grid') => void;
  setProductView: (view: 'table' | 'grid') => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
};

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: 'light',
      sidebarCollapsed: false,
      brandView: 'table',
      productView: 'table',
      setBrandView: (brandView) => set({ brandView }),
      setProductView: (productView) => set({ productView }),
      toggleTheme: () => set(({ theme }) => ({ theme: theme === 'light' ? 'dark' : 'light' })),
      toggleSidebar: () => set(({ sidebarCollapsed }) => ({ sidebarCollapsed: !sidebarCollapsed })),
    }),
    { name: 'commerce-admin-preferences' },
  ),
);
