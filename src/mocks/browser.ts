import { analyticsHandlers } from './handlers/analytics';
import { cmsHandlers } from './handlers/cms';
import { promotionHandlers } from './handlers/promotions';
import { reviewHandlers } from './handlers/reviews';
import { returnHandlers } from './handlers/returns';
import { shippingHandlers } from './handlers/shipping';
import { paymentHandlers } from './handlers/payments';
import { orderHandlers } from './handlers/orders';
import { customerHandlers } from './handlers/customers';
import { setupWorker } from 'msw/browser';
import { attributeHandlers } from './handlers/attributes';
import { authHandlers } from './handlers/auth';
import { brandHandlers } from './handlers/brands';
import { categoryHandlers } from './handlers/categories';
import { dashboardHandlers } from './handlers/dashboard';
import { notificationHandlers } from './handlers/notifications';
import { productHandlers } from './handlers/products';
import { inventoryHandlers } from './handlers/inventory';
import { warehouseHandlers } from './handlers/warehouses';
import { sellerHandlers } from './handlers/sellers';
import { supportHandlers } from './handlers/support';

import { settingsHandlers } from './handlers/settings';
import { attachAudit } from './audit-hook';
import { guardHandler } from './handlers/guard';
import { accessHandlers } from './handlers/access';

export const worker = setupWorker(
  // The guard must stay first: it decides whether the handlers below may run.
  guardHandler,
  ...accessHandlers,
  ...settingsHandlers,
  ...authHandlers,
  ...attributeHandlers,
  ...dashboardHandlers,
  ...categoryHandlers,
  ...brandHandlers,
  ...productHandlers,
  ...inventoryHandlers,
  ...warehouseHandlers,
  ...orderHandlers,
  ...paymentHandlers,
  ...shippingHandlers,
  ...returnHandlers,
  ...promotionHandlers,
  ...cmsHandlers,
  ...reviewHandlers,
  ...customerHandlers,
  ...sellerHandlers,
  ...supportHandlers,
  ...notificationHandlers,
  ...analyticsHandlers,
);

attachAudit(worker.events as unknown as Parameters<typeof attachAudit>[0]);
