import { getEnv } from "../../lib/env";
import {
  backupDatabase,
  listBackups,
  restoreBackup,
} from "../../lib/backup";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { getDb, closeDatabase, reopenDatabase } from "../../lib/db";
import type { Session } from "../../lib/auth";
import type { Database } from "better-sqlite3";
import { logger } from "../../lib/logger";

// مسار القاعدة وقت الاستدعاء (وليس وقت الاستيراد) — من getEnv().
function getDbPath(): string {
  return getEnv().DB_PATH;
}

// وصلـة آمنة للـ sqlite الخام (قد تكون null قبل init أو بعد close).
// drizzle (better-sqlite3) يخزن الاتصال تحت الخاصية "client" —
// نجرّب أكثر من اسم للتوافق مع إصدارات drizzle المختلفة.
function getRawSqlite(): Database | null {
  try {
    const drizzleDb = getDb() as unknown as {
      client?: Database;
      session?: { client?: Database };
      $client?: Database;
    };
    return (
      drizzleDb.$client ??
      drizzleDb.session?.client ??
      drizzleDb.client ??
      null
    );
  } catch {
    return null;
  }
}

// كتابة كل معاملات WAL إلى ملف القاعدة الرئيسي قبل النسخ/الاستعادة.
function walCheckpoint(mode: "PASSIVE" | "TRUNCATE" = "TRUNCATE"): void {
  const sqlite = getRawSqlite();
  if (!sqlite) return;
  try {
    sqlite.pragma(`wal_checkpoint(${mode})`);
  } catch (err) {
    logger.warn("[backup] تعذّر wal_checkpoint — نكمل بدونه", err);
  }
}

// ============================================================
// إنشاء نسخة
// ============================================================
export async function createBackup(session: Session) {
  const dbPath = getDbPath();
  // دفع معاملات WAL إلى الملف الرئيسي حتى لا تفقد النسخة أحدث البيانات
  walCheckpoint("TRUNCATE");

  const filePath = backupDatabase(dbPath, "manual");
  if (!filePath) {
    logger.error(`[backup] فشل النسخ — DB_PATH="${dbPath}"`);
    throw new Error("فشل إنشاء النسخة الاحتياطية.");
  }
  logger.info(`[backup] نسخة يدوية: ${filePath}`);
  return { filePath };
}

// ============================================================
// نسخة تلقائية مجدولة — بلا جلسة مستخدم (يستدعيها المُجدوِل)
// نفس منطق النسخة اليدوية لكن الاسم app-auto-* والمستدعي خلفي.
// ============================================================
export async function createAutoBackup(): Promise<{ filePath: string } | null> {
  const dbPath = getDbPath();
  // دفع معاملات WAL إلى الملف الرئيسي حتى لا تفقد النسخة أحدث البيانات
  walCheckpoint("TRUNCATE");

  const filePath = backupDatabase(dbPath, "auto");
  if (!filePath) {
    logger.error(`[backup] فشل النسخ التلقائي — DB_PATH="${dbPath}"`);
    return null;
  }
  logger.info(`[backup] نسخة مجدولة تلقائيًا: ${filePath}`);
  return { filePath };
}

// ============================================================
// قائمة النسخ
// ============================================================
export async function listBackupsFiles() {
  return listBackups().map((b) => ({
    name: b.name,
    path: b.path,
    size: b.size,
    date: b.date.toISOString(),
  }));
}

// ============================================================
// استعادة نسخة
// ============================================================
export async function restoreBackupFile(
  backupPath: string
): Promise<{ success: true; requiresRestart: true }> {
  const dbPath = getDbPath();

  // 1) دفع معاملات WAL الحالية للقرص قبل الإغلاق
  walCheckpoint("TRUNCATE");

  // 2) إغلاق الاتصال — النسخ فوق قاعدة مفتوحة يفسدها
  closeDatabase();

  // 3) الاستعادة (تنظّف -wal/-shm القديمة داخليًا قبل النسخ)
  const ok = restoreBackup(backupPath, dbPath);
  if (!ok) {
    // لا نرجع القاعدة القديمة ونتركها مغلقة — نعيد فتحها كما كانت
    // (النسخة الأصلية ما تزال موجودة؛ لم تُمس إلا -wal/-shm).
    reopenDatabase();
    throw new Error("فشل استعادة النسخة الاحتياطية.");
  }

  // 4) إعادة فتح القاعدة على الملف المستعاد — بنفس مجلد migrations
  //    الذي استُخدم عند الإقلاع (reopenDatabase يتذكره)، وإلا رمى drizzle
  //    "Can't find meta/_journal.json file" في البناء النهائي.
  reopenDatabase();

  logger.info(`[backup] تمت الاستعادة بنجاح: ${backupPath} → ${dbPath}`);
  return { success: true, requiresRestart: true };
}

// ============================================================
// Controllers — نفس التواقيع القديمة (لا تغيير في التسجيل)
// ============================================================
export const createBackupController = requireAuth(
  requirePermission("backup.export", async (_input: any, session: any) =>
    createBackup(session)
  )
);

export const listBackupsController = requireAuth(
  async (_input: unknown, _session?: any) => listBackupsFiles()
);

export const restoreBackupController = requireAuth(
  requirePermission("backup.import", async (input: any, _session?: any) =>
    restoreBackupFile(input.backupPath)
  )
);
