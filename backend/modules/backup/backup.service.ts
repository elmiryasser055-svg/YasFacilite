// backend/modules/backup/backup.service.ts
import { getDb } from "../../lib/db";
import { appSettings } from "../../../db/schema";
import { eq } from "drizzle-orm";
import {
  backupDatabase,
  listBackups,
  restoreBackup,
} from "../../lib/backup";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import type { Session } from "../../lib/auth";

const DB_PATH = process.env.DB_PATH || "";

export async function createBackup(session: Session) {
  const filePath = backupDatabase(DB_PATH, "manual");
  if (!filePath) {
    throw new Error("فشل إنشاء النسخة الاحتياطية.");
  }
  return { filePath };
}

export async function listBackupsFiles() {
  return listBackups().map((b) => ({
    name: b.name,
    path: b.path,
    size: b.size,
    date: b.date.toISOString(),
  }));
}

export async function restoreBackupFile(
  backupPath: string
): Promise<{ success: true; requiresRestart: true }> {
  const ok = restoreBackup(backupPath, DB_PATH);
  if (!ok) {
    throw new Error("فشل استعادة النسخة الاحتياطية.");
  }
  return { success: true, requiresRestart: true };
}

// Controllers
export const createBackupController = requireAuth(
  requirePermission("backup.export", async (_input: any, session: any) =>
    createBackup(session)
  )
);

export const listBackupsController = requireAuth(async (_input: unknown, _session?: any) =>
  listBackupsFiles()
);

export const restoreBackupController = requireAuth(
  requirePermission("backup.import", async (input: any, _session?: any) =>
    restoreBackupFile(input.backupPath)
  )
);

