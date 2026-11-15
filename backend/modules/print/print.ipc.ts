// backend/modules/print/print.ipc.ts
// تسجيل قنوات IPC لوحدة الطباعة.

import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./print.controller";

export function registerPrintIpcHandlers() {
  // جلب بيانات نموذج DEMANDE DE PRELEVEMENT لبند عقد.
  ipcMain.handle("print:getPrelevementData", (_e, input) =>
    withErrorHandling(
      "print:getPrelevementData",
      controller.getPrelevementDataController
    )(input)
  );
}
