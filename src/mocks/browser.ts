import { customerAuthHandlers } from './handlers/customer-auth';
import { storefrontHandlers } from './handlers/storefront';
import { orderHandlers } from './handlers/orders';
import {customerHandlers} from './handlers/customers';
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

export const worker = setupWorker(
  ...storefrontHandlers,
  ...customerAuthHandlers,
  ...authHandlers,
  ...attributeHandlers,
  ...dashboardHandlers,
  ...categoryHandlers,
  ...brandHandlers,
  ...productHandlers,
  ...inventoryHandlers,
  ...warehouseHandlers,
  ...orderHandlers,
  ...customerHandlers,
  ...sellerHandlers,
  ...notificationHandlers,
);
