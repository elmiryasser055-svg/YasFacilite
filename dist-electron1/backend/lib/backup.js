"use strict";
// backend/lib/backup.ts
// YasFacilite — النسخ الاحتياطي التلقائي واليدوي.
// مطابق لـ ProjectAnalysis.md قسم P0 #11.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBackupDir = getBackupDir;
exports.backupDatabase = backupDatabase;
exports.pruneOldBackups = pruneOldBackups;
exports.restoreBackup = restoreBackup;
exports.listBackups = listBackups;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const logger_1 = require("./logger");
const MAX_BACKUPS = 5; // عدد النسخ المحتفظ بها
const BACKUP_DIR_NAME = "backups";
// ============================================================
// مسار النسخ الاحتياطي
// ============================================================
// المجلد الافتراضي: userData/backups
// يمكن للمستخدم تغييره في الإعدادات (backup_dir).
function getBackupDir() {
    const settingsPath = node_path_1.default.join(electron_1.app.getPath("userData"), "app_settings.json");
    try {
        if (node_fs_1.default.existsSync(settingsPath)) {
            const settings = JSON.parse(node_fs_1.default.readFileSync(settingsPath, "utf-8"));
            if (settings.backup_dir && node_fs_1.default.existsSync(settings.backup_dir)) {
                return settings.backup_dir;
            }
        }
    }
    catch {
        // ignore — استخدم الافتراضي
    }
    return node_path_1.default.join(electron_1.app.getPath("userData"), BACKUP_DIR_NAME);
}
// ============================================================
// نسخة احتياطية تلقائية (قبل migration، قبل استيراد RETOUR، يوميًا)
// ============================================================
function backupDatabase(dbPath, reason = "auto") {
    const backupDir = getBackupDir();
    node_fs_1.default.mkdirSync(backupDir, { recursive: true });
    if (!node_fs_1.default.existsSync(dbPath)) {
        logger_1.logger.warn(`[backup] DB not found: ${dbPath}`);
        return null;
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupName = `app-${reason}-${timestamp}.sqlite`;
    const backupPath = node_path_1.default.join(backupDir, backupName);
    try {
        // نسخ ملف القاعدة (WAL mode قد يكون له ملف -wal و -shm)
        node_fs_1.default.copyFileSync(dbPath, backupPath);
        const walPath = `${dbPath}-wal`;
        if (node_fs_1.default.existsSync(walPath)) {
            node_fs_1.default.copyFileSync(walPath, `${backupPath}-wal`);
        }
        logger_1.logger.info(`[backup] نسخة احتياطية: ${backupPath} (سبب: ${reason})`);
        pruneOldBackups(backupDir);
        return backupPath;
    }
    catch (err) {
        logger_1.logger.error(`[backup] فشل النسخ الاحتياطي`, err);
        return null;
    }
}
// ============================================================
// تنظيف النسخ القديمة
// ============================================================
function pruneOldBackups(backupDir, keep = MAX_BACKUPS) {
    try {
        const files = node_fs_1.default
            .readdirSync(backupDir)
            .filter((f) => f.startsWith("app-") && f.endsWith(".sqlite"))
            .sort()
            .reverse(); // الأحدث أولاً
        const toDelete = files.slice(keep);
        for (const file of toDelete) {
            const filePath = node_path_1.default.join(backupDir, file);
            node_fs_1.default.rmSync(filePath, { force: true });
            // حذف ملف WAL المرتبط
            node_fs_1.default.rmSync(`${filePath}-wal`, { force: true });
        }
        if (toDelete.length > 0) {
            logger_1.logger.info(`[backup] حذف ${toDelete.length} نسخة قديمة`);
        }
    }
    catch (err) {
        logger_1.logger.error(`[backup] فشل تنظيف النسخ القديمة`, err);
    }
}
// ============================================================
// استعادة نسخة احتياطية
// ============================================================
function restoreBackup(backupPath, dbPath) {
    try {
        if (!node_fs_1.default.existsSync(backupPath)) {
            logger_1.logger.error(`[backup] ملف النسخة غير موجود: ${backupPath}`);
            return false;
        }
        // إغلاق DB يجب أن يتم قبل الاستعادة (يُستدعى من main.ts)
        node_fs_1.default.copyFileSync(backupPath, dbPath);
        const walPath = `${backupPath}-wal`;
        if (node_fs_1.default.existsSync(walPath)) {
            node_fs_1.default.copyFileSync(walPath, `${dbPath}-wal`);
        }
        logger_1.logger.info(`[backup] استعادة: ${backupPath} → ${dbPath}`);
        return true;
    }
    catch (err) {
        logger_1.logger.error(`[backup] فشل الاستعادة`, err);
        return false;
    }
}
// ============================================================
// تصدير/استيراد CSV/Excel (يدوي)
// ============================================================
function listBackups() {
    const backupDir = getBackupDir();
    if (!node_fs_1.default.existsSync(backupDir))
        return [];
    return node_fs_1.default
        .readdirSync(backupDir)
        .filter((f) => f.startsWith("app-") && f.endsWith(".sqlite"))
        .sort()
        .reverse()
        .map((name) => {
        const filePath = node_path_1.default.join(backupDir, name);
        const stat = node_fs_1.default.statSync(filePath);
        return {
            name,
            path: filePath,
            size: stat.size,
            date: stat.mtime,
        };
    });
}
