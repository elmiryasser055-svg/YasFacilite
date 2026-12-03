
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as service from "./backup.service";

export function registerBackupIpcHandlers() {
  // ✅ الاسم الصحيح: "backups:list" (مطابق لـ preload + frontend + العقد)
  ipcMain.handle("backups:list", () =>
    withErrorHandling("backups:list", service.listBackupsController)({})
  );

  ipcMain.handle("backup:create", () =>
    withErrorHandling("backup:create", service.createBackupController)({})
  );

  ipcMain.handle("backup:restore", (_e, input) =>
    withErrorHandling("backup:restore", service.restoreBackupController)(input)
  );
}