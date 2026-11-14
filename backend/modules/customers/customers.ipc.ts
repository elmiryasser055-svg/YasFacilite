// backend/modules/customers/customers.ipc.ts
// تسجيل قنوات IPC للزبائن.

import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./customers.controller";

export function registerCustomersIpcHandlers() {
  ipcMain.handle("customers:create", (_e, input) =>
    withErrorHandling("customers:create", controller.createCustomerController)(input)
  );
  ipcMain.handle("customers:update", (_e, input) =>
    withErrorHandling("customers:update", controller.updateCustomerController)(input)
  );
  ipcMain.handle("customers:delete", (_e, input) =>
    withErrorHandling("customers:delete", controller.deleteCustomerController)(input)
  );
  ipcMain.handle("customers:search", (_e, input) =>
    withErrorHandling("customers:search", controller.searchCustomersController)(input)
  );
  ipcMain.handle("customers:get", (_e, input) =>
    withErrorHandling("customers:get", controller.getCustomerController)(input)
  );
}

