import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type ReadState = {
  read: Record<string, boolean>;
  setRead: (ids: string[], read: boolean) => void;
};

export const useNotificationRead = create<ReadState>()(
  persist(
    (set) => ({
      read: {},
      setRead: (ids, read) =>
        set((state) => ({
          read: { ...state.read, ...Object.fromEntries(ids.map((id) => [id, read])) },
        })),
    }),
    { name: 'commerce-admin-notifications' },
  ),
);
