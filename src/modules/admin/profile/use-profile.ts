import { create } from 'zustand';
import { useState } from 'react';
import { readProfile, writeProfile, type AdminProfile } from './profile';

type State = {
  changed: Record<string, AdminProfile>;
  save: (email: string, profile: AdminProfile) => void;
};

const useProfiles = create<State>()((set) => ({
  changed: {},
  save: (email, profile) => {
    writeProfile(email, profile);
    set(({ changed }) => ({ changed: { ...changed, [email]: profile } }));
  },
}));

export function useProfile(email?: string) {
  const changed = useProfiles((state) => (email ? state.changed[email] : undefined));
  const save = useProfiles((state) => state.save);
  const [initial] = useState(() => (email ? { email, profile: readProfile(email) } : undefined));
  const profile = email
    ? (changed ?? (initial?.email === email ? initial.profile : readProfile(email)))
    : undefined;
  return { profile, save };
}
