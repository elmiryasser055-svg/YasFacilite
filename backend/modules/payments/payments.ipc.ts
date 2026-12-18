// backend/modules/payments/payments.ipc.ts
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./payments.controller";

export function registerPaymentsIpcHandlers() {
  ipcMain.handle("payments:create", (_e, input) =>
    withErrorHandling("payments:create", controller.createPaymentController)(input)
  );
  ipcMain.handle("payments:getByCustomer", (_e, input) =>
    withErrorHandling("payments:getByCustomer", controller.getByCustomerController)(input)
  );
  // نظرة عقود الزبون — العقود والبنود مع المتبقي وأسطر أشهر الدفع
  ipcMain.handle("payments:getCustomerContracts", (_e, input) =>
    withErrorHandling("payments:getCustomerContracts", controller.getCustomerContractsController)(input)
  );
}
