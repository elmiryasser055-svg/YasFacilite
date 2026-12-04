
import { registerAuthIpcHandlers } from "./auth/auth.ipc";
import { registerCustomersIpcHandlers } from "./customers/customers.ipc";
import { registerProductsIpcHandlers } from "./products/products.ipc";
import { registerContractsIpcHandlers } from "./contracts/contracts.ipc";
import { registerDebitsIpcHandlers } from "./debits/debits.ipc";
import { registerPaymentsIpcHandlers } from "./payments/payments.ipc";
import { registerReportsIpcHandlers } from "./reports/reports.ipc";
import { registerBackupIpcHandlers } from "./backup/backup.ipc";
import { registerLicensingIpcHandlers } from "./licensing/licensing.ipc";
import { registerSettingsIpcHandlers } from "./settings/settings.ipc";
import { registerSystemIpcHandlers } from "./system/system.ipc";
import { registerPrintIpcHandlers } from "./print/print.ipc";
import { registerCollectionReportsIpc } from "./reports/collection.ipc";
import { registerCategoriesIpcHandlers } from "./categories/categories.ipc";
import { registerSyncIpcHandlers } from "./sync/sync.ipc";

export function registerAllIpcHandlers() {
  registerAuthIpcHandlers();
  registerCustomersIpcHandlers();
  registerProductsIpcHandlers();
  registerContractsIpcHandlers();
  registerDebitsIpcHandlers();
  registerPaymentsIpcHandlers();
  registerReportsIpcHandlers();
  registerBackupIpcHandlers();
  registerLicensingIpcHandlers();
  registerSettingsIpcHandlers();
  registerSystemIpcHandlers();
  registerPrintIpcHandlers();
  registerCollectionReportsIpc();
  registerCategoriesIpcHandlers();
  registerSyncIpcHandlers();

}