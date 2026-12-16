// backend/modules/debits/debits.ipc.ts

import { ipcMain, dialog } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./debits.controller";

export function registerDebitsIpcHandlers() {
  // شاشة اقتطاعات الشهر
  ipcMain.handle("debits:getMonthly", (_e, input) =>
    withErrorHandling("debits:getMonthly", controller.getMonthlyController)(input)
  );

  // تصدير الزبائن الحديثو التسجيل (كان ETAT BALAYAGE — القناة باسمها
  // القديم للحفاظ على قائمة القنوات المسموحة دون تغيير)
  ipcMain.handle("debits:exportBalayage", (_e, input) =>
    withErrorHandling("debits:exportBalayage", controller.exportBalayageController)(input)
  );

  // استيراد RETOUR
  ipcMain.handle("debits:importRetour", (_e, input) =>
    withErrorHandling("debits:importRetour", controller.importRetourController)(input)
  );

  // تحديث حالة قسط
  ipcMain.handle("debits:updateStatus", (_e, input) =>
    withErrorHandling("debits:updateStatus", controller.updateStatusController)(input)
  );

  // تقسيم قسط إلى أجزاء متساوية — كل جزء بسطر مستقل في ETAT BALAYAGE
  ipcMain.handle("debits:splitInstallment", (_e, input) =>
    withErrorHandling("debits:splitInstallment", controller.splitInstallmentController)(input)
  );

  // إلغاء التقسيم واستعادة القسط الأصلي (قبل اقتطاع أي جزء)
  ipcMain.handle("debits:unsplitInstallment", (_e, input) =>
    withErrorHandling("debits:unsplitInstallment", controller.unsplitInstallmentController)(input)
  );

  // فتح حوار اختيار ملف RETOUR — يُرجع المسار الحقيقي للملف.
  // ضروري لأن importRetour يقرأ من القرص مباشرةً، ولا يمكن للـ renderer
  // (sandbox) إنتاج مسار حقيقي. نفس النمط الذي يستعمله exportBalayage
  // مع dialog.showSaveDialog.
  ipcMain.handle("dialog:openRetourFile", () =>
    withErrorHandling("dialog:openRetourFile", async () => {
      const result = await dialog.showOpenDialog({
        title: "اختيار ملف RETOUR",
        properties: ["openFile"],
        filters: [
          { name: "Texte RETOUR", extensions: ["txt"] },
          { name: "Tous les fichiers", extensions: ["*"] },
        ],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { filePath: null as string | null };
      }
      return { filePath: result.filePaths[0] };
    })(null)
  );
}
