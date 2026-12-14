
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { logger } from "./logger";

const MAX_BACKUPS = 10; // عدد النسخ المحتفظ بها
const BACKUP_DIR_NAME = "backups";

// ============================================================
// مسار النسخ الاحتياطي
// ============================================================

// المجلد الافتراضي: userData/backups
// يمكن للمستخدم تغييره في الإعدادات (backup_dir).
export function getBackupDir(): string {
  const settingsPath = path.join(app.getPath("userData"), "app_settings.json");
  try {
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
      if (settings.backup_dir && fs.existsSync(settings.backup_dir)) {
        return settings.backup_dir;
      }
    }
  } catch {
    // ignore — استخدم الافتراضي
  }
  return path.join(app.getPath("userData"), BACKUP_DIR_NAME);
}

// ============================================================
// نسخة احتياطية تلقائية (قبل migration، قبل استيراد RETOUR، يوميًا)
// ============================================================

export function backupDatabase(dbPath: string, reason: string = "auto"): string | null {
  const backupDir = getBackupDir();
  fs.mkdirSync(backupDir, { recursive: true });

  if (!dbPath) {
    logger.error("[backup] DB_PATH فارغ — لا يمكن إنشاء النسخة.");
    return null;
  }
  if (!fs.existsSync(dbPath)) {
    logger.warn(`[backup] DB not found: ${dbPath}`);
    return null;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupName = `app-${reason}-${timestamp}.sqlite`;
  const backupPath = path.join(backupDir, backupName);
  // 🔧 نسخ ذرّ: ملف مؤقت ثم rename — لا نسخة ناقصة عند الانقطاع
  const tmpPath = `${backupPath}.tmp`;

  try {
    // نسخ ملف القاعدة (WAL mode قد يكون له ملف -wal و -shm)
    fs.copyFileSync(dbPath, tmpPath);
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      fs.copyFileSync(walPath, `${tmpPath}-wal`);
    }
    // الرفع الذرّ للملف الرئيسي ثم ملف WAL المرتبط
    fs.renameSync(tmpPath, backupPath);
    if (fs.existsSync(`${tmpPath}-wal`)) {
      fs.renameSync(`${tmpPath}-wal`, `${backupPath}-wal`);
    }
    logger.info(`[backup] نسخة احتياطية: ${backupPath} (سبب: ${reason})`);
    pruneOldBackups(backupDir);
    return backupPath;
  } catch (err) {
    // تنظيف الملفات المؤقتة عند الفشل
    try {
      fs.rmSync(tmpPath, { force: true });
      fs.rmSync(`${tmpPath}-wal`, { force: true });
    } catch { /* ignore */ }
    logger.error(`[backup] فشل النسخ الاحتياطي`, err);
    return null;
  }
}

// ============================================================
// تنظيف النسخ القديمة
// ============================================================

export function pruneOldBackups(backupDir: string, keep: number = MAX_BACKUPS): void {
  try {
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith("app-") && f.endsWith(".sqlite"))
      .sort()
      .reverse(); // الأحدث أولاً

    const toDelete = files.slice(keep);
    for (const file of toDelete) {
      const filePath = path.join(backupDir, file);
      fs.rmSync(filePath, { force: true });
      // حذف ملف WAL المرتبط
      fs.rmSync(`${filePath}-wal`, { force: true });
    }
    if (toDelete.length > 0) {
      logger.info(`[backup] حذف ${toDelete.length} نسخة قديمة`);
    }
  } catch (err) {
    logger.error(`[backup] فشل تنظيف النسخ القديمة`, err);
  }
}

// ============================================================
// استعادة نسخة احتياطية
// ============================================================

// ⚠️ يجب أن تكون القاعدة مغلقة قبل الاستدعاء
// (backup.service.ts يتولى closeDatabase → restoreBackup → initDatabase).
export function restoreBackup(backupPath: string, dbPath: string): boolean {
  try {
    if (!fs.existsSync(backupPath)) {
      logger.error(`[backup] ملف النسخة غير موجود: ${backupPath}`);
      return false;
    }

    // 🔧 حذف -wal/-shm القديمين للوجهة قبل النسخ:
    // لو بقيا، يعيد SQLite تشغيل WAL قديم فوق النسخة المستعادة
    // فتعود بيانات قديمة أو تُرفض القاعدة كمعطوبة.
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });

    fs.copyFileSync(backupPath, dbPath);
    const walPath = `${backupPath}-wal`;
    if (fs.existsSync(walPath)) {
      fs.copyFileSync(walPath, `${dbPath}-wal`);
    }
    logger.info(`[backup] استعادة: ${backupPath} → ${dbPath}`);
    return true;
  } catch (err) {
    logger.error(`[backup] فشل الاستعادة`, err);
    return false;
  }
}

// ============================================================
// قائمة النسخ المتوفرة
// ============================================================

export function listBackups(): { name: string; path: string; size: number; date: Date }[] {
  const backupDir = getBackupDir();
  if (!fs.existsSync(backupDir)) return [];

  return fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith("app-") && f.endsWith(".sqlite"))
    .sort()
    .reverse()
    .map((name) => {
      const filePath = path.join(backupDir, name);
      const stat = fs.statSync(filePath);
      return {
        name,
        path: filePath,
        size: stat.size,
        date: stat.mtime,
      };
    });
}