import type { CustomerSession } from '../auth/contracts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
type CustomerState = {
  session: CustomerSession | null;
  initialized: boolean;
  cartCount: number;
  wishlistCount: number;
  search: string;
  location: string;
  dismissed: string;
  drawer: boolean;
  set: (patch: Partial<Omit<CustomerState, 'set'>>) => void;
};
export const useCustomer = create<CustomerState>()(
  persist(
    (set) => ({
      session: null,
      initialized: false,
      cartCount: 0,
      wishlistCount: 0,
      search: '',
      location: '',
      dismissed: '',
      drawer: false,
      set: (patch) => set(patch),
    }),
    {
      name: 'storefront-preferences-v1',
      partialize: ({ location, dismissed }) => ({ location, dismissed }),
    },
  ),
);
