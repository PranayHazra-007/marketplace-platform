import { apiRequest } from '@/services/api/client';
import type { AdminUser, LoginCredentials } from '../types';

export const signIn = (credentials: LoginCredentials) =>
  apiRequest<AdminUser>('/admin/auth/login', { method: 'POST', body: JSON.stringify(credentials) });

export type DemoUser = { id: string; name: string; status: string; roles: string[] };
export const demoUsers = () => apiRequest<DemoUser[]>('/admin/auth/demo-users');
export const demoSignIn = (userId: string) =>
  apiRequest<AdminUser>('/admin/auth/demo-login', { method: 'POST', body: JSON.stringify({ userId }) });

export const signOut = () =>
  apiRequest<{ success: true }>('/admin/auth/logout', { method: 'POST' });
