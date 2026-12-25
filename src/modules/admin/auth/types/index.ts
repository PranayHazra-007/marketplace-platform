export type AdminRole = 'SUPER_ADMIN';
export type AdminUser = {
  name: string;
  email: string;
  role: AdminRole;
  status: 'ACTIVE' | 'SUSPENDED';
};
export type LoginCredentials = { email: string; password: string };
