
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./sync.controller";

export function registerSyncIpcHandlers() {
  // حالة المزامنة (هوية الجهاز، آخر تبادل، عدّ الصفوف)
  ipcMain.handle("sync:getStatus", () =>
    withErrorHandling("sync:getStatus", controller.getStatusController)(null)
  );

  // تصدير ملف مزامنة (حوار حفظ + كتابة الملف)
  ipcMain.handle("sync:exportFile", (_e, input) =>
    withErrorHandling("sync:exportFile", controller.exportFileController)(input)
  );

  // فحص ملف ورد وعرض ملخصه قبل التطبيق (بدون دمج)
  ipcMain.handle("sync:inspectFile", (_e, input) =>
    withErrorHandling("sync:inspectFile", controller.inspectFileController)(input)
  );

  // استيراد ودمج ملف المزامنة داخل transaction
  ipcMain.handle("sync:importFile", (_e, input) =>
    withErrorHandling("sync:importFile", controller.importFileController)(input)
  );
}