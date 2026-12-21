// backend/modules/contracts/contracts.ipc.ts

import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./contracts.controller";

export function registerContractsIpcHandlers() {
  // إنشاء بند عقد (يُنشئ العقد الأب تلقائيًا)
  ipcMain.handle("contracts:createItem", (_e, input) =>
    withErrorHandling("contracts:createItem", controller.createContractItemController)(input)
  );

  // عقود زبون
  ipcMain.handle("contracts:getByCustomer", (_e, input) =>
    withErrorHandling("contracts:getByCustomer", controller.getByCustomerController)(input)
  );

  // عقد واحد
  ipcMain.handle("contracts:get", (_e, input) =>
    withErrorHandling("contracts:get", controller.getContractController)(input)
  );

  // بنود عقد
  ipcMain.handle("contractItems:getByContract", (_e, input) =>
    withErrorHandling("contractItems:getByContract", controller.getItemsByContractController)(input)
  );

  // دفعات (أقساط) عقد — قسم «دفعات العقد» في صفحة العقود
  ipcMain.handle("contracts:getInstallments", (_e, input) =>
    withErrorHandling("contracts:getInstallments", controller.getInstallmentsByContractController)(input)
  );

  // حذف بند
  ipcMain.handle("contractItems:delete", (_e, input) =>
    withErrorHandling("contractItems:delete", controller.deleteContractItemController)(input)
  );

  // حذف عقد كامل — العقد + بنوده + أقساطه (زر «حذف العقد» في صفحة العقود)
  ipcMain.handle("contracts:delete", (_e, input) =>
    withErrorHandling("contracts:delete", controller.deleteContractController)(input)
  );

  // توقيف اقتطاع عقد — أقساطه المعلّقة تصبح «متوقفة» وحالته وبنوده
  // «الاقتطاع متوقف» (رسالة توقيف الاقتطاع في صفحة الطباعة)
  ipcMain.handle("contracts:stopDeduction", (_e, input) =>
    withErrorHandling("contracts:stopDeduction", controller.stopDeductionController)(input)
  );
}
