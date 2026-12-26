export type AdminRole = 'SUPER_ADMIN' | 'ADMIN';
export type AdminUser = {
  /** Identity in the access store. Sessions saved before Phase 20 have none and must sign in again. */
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: 'ACTIVE' | 'SUSPENDED';
};
export type LoginCredentials = { email: string; password: string };
