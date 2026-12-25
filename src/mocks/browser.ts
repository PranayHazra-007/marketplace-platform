import { setupWorker } from 'msw/browser';
import { authHandlers } from './handlers/auth';
import { categoryHandlers } from './handlers/categories';
import { dashboardHandlers } from './handlers/dashboard';
import { notificationHandlers } from './handlers/notifications';

export const worker = setupWorker(
  ...authHandlers,
  ...dashboardHandlers,
  ...categoryHandlers,
  ...notificationHandlers,
);
