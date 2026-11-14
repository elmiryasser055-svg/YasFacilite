// backend/modules/backup/backup.ipc.ts
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as service from "./backup.service";

export function registerBackupIpcHandlers() {
  ipcMain.handle("backup:create", () =>
    withErrorHandling("backup:create", service.createBackupController)({})
  );
  ipcMain.handle("backup:list", () =>
    withErrorHandling("backup:list", service.listBackupsController)({})
  );
  ipcMain.handle("backup:restore", (_e, input) =>
    withErrorHandling("backup:restore", service.restoreBackupController)(input)
  );
}

