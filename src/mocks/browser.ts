import { setupWorker } from 'msw/browser';
import { authHandlers } from './handlers/auth';
import { brandHandlers } from './handlers/brands';
import { categoryHandlers } from './handlers/categories';
import { dashboardHandlers } from './handlers/dashboard';
import { notificationHandlers } from './handlers/notifications';

export const worker = setupWorker(
  ...authHandlers,
  ...dashboardHandlers,
  ...categoryHandlers,
  ...brandHandlers,
  ...notificationHandlers,
);
