"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.restoreBackupController = exports.listBackupsController = exports.createBackupController = void 0;
exports.createBackup = createBackup;
exports.listBackupsFiles = listBackupsFiles;
exports.restoreBackupFile = restoreBackupFile;
const backup_1 = require("../../lib/backup");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const DB_PATH = process.env.DB_PATH || "";
async function createBackup(session) {
    const filePath = (0, backup_1.backupDatabase)(DB_PATH, "manual");
    if (!filePath) {
        throw new Error("فشل إنشاء النسخة الاحتياطية.");
    }
    return { filePath };
}
async function listBackupsFiles() {
    return (0, backup_1.listBackups)().map((b) => ({
        name: b.name,
        path: b.path,
        size: b.size,
        date: b.date.toISOString(),
    }));
}
async function restoreBackupFile(backupPath) {
    const ok = (0, backup_1.restoreBackup)(backupPath, DB_PATH);
    if (!ok) {
        throw new Error("فشل استعادة النسخة الاحتياطية.");
    }
    return { success: true, requiresRestart: true };
}
// Controllers
exports.createBackupController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("backup.export", async (_input, session) => createBackup(session)));
exports.listBackupsController = (0, ipcAuthGuard_1.requireAuth)(async (_input, _session) => listBackupsFiles());
exports.restoreBackupController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("backup.import", async (input, _session) => restoreBackupFile(input.backupPath)));
