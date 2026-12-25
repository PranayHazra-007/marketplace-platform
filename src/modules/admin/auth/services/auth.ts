import { apiRequest } from '@/services/api/client';
import type { AdminUser, LoginCredentials } from '../types';

export const signIn = (credentials: LoginCredentials) =>
  apiRequest<AdminUser>('/admin/auth/login', { method: 'POST', body: JSON.stringify(credentials) });

export const signOut = () =>
  apiRequest<{ success: true }>('/admin/auth/logout', { method: 'POST' });
