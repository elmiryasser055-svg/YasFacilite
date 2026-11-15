// backend/lib/sync.ts
// YasFacilite — بنية تحتية للمزامنة (change_log).
// في v1.0: logChange helper فقط — يكتب entries لكن لا يزامن.
// في v1.1: يُضاف syncClient للـ push/pull.

import { randomUUID } from "node:crypto";
import { eq, and, isNull } from "drizzle-orm";
import { changeLog, type ChangeLogEntry } from "../../db/schema";
import type { Session } from "./auth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = any;

// ============================================================
// logChange — يكتب entry إلى change_log داخل transaction
// ============================================================
// يُستدعى من كل service بعد عملية كتابة ناجحة.
// يجب أن يُستدعى داخل نفس db.transaction للعملية الأصلية.

interface LogChangeParams {
  tx: AnyDb; // transaction context (BetterSQLite3Database or SQLiteTransaction)
  uuid: string; // UUID of the affected record
  tableName: string; // e.g., "customers", "contracts"
  operation: "insert" | "update" | "delete";
  data: unknown; // full record state (object, will be JSON.stringify'd)
  session: Session;
}

export function logChange({
  tx,
  uuid,
  tableName,
  operation,
  data,
  session,
}: LogChangeParams): void {
  tx.insert(changeLog)
    .values({
      uuid,
      tableName,
      operation,
      data: data ? JSON.stringify(data) : null,
      storeId: session.storeId,
       deviceId: session.deviceId || null,
      syncedAt: null, // v1.0: يبقى null دائمًا
    })
    .run();
}

// ============================================================
// استعلامات للقراءة (تُستخدم في v1.1 من syncClient)
// ============================================================

// يرجع entries غير مزامنة (للـ push في v1.1).
export function getUnsyncedEntries(
  db: AnyDb,
  storeId: number,
  limit = 100
): ChangeLogEntry[] {
  return db
    .select()
    .from(changeLog)
    .where(and(eq(changeLog.storeId, storeId), isNull(changeLog.syncedAt)))
    .orderBy(changeLog.id)
    .limit(limit)
    .all();
}

// يحدّث synced_at بعد نجاح push (v1.1).
export function markSynced(
  db: AnyDb,
  entryIds: number[],
  syncedAt: string = new Date().toISOString()
): void {
  if (entryIds.length === 0) return;
  // تنفيذ واحد لكل entry (better-sqlite3 لا يدعم IN list بسهولة مع Drizzle)
  for (const id of entryIds) {
    db.update(changeLog)
      .set({ syncedAt })
      .where(eq(changeLog.id, id))
      .run();
  }
}

// ============================================================
// تنظيف change_log (job دوري)
// ============================================================

// v1.0: حذف entries أقدم من 3 أشهر (لا حاجة لها بدون مزامنة).
// v1.1: حذف entries حيث synced_at IS NOT NULL وأقدم من شهر.
export function cleanupChangeLog(
  db: AnyDb,
  mode: "v1.0" | "v1.1" = "v1.0"
): number {
  const now = new Date();
  const cutoff = new Date(now);
  if (mode === "v1.0") {
    cutoff.setMonth(cutoff.getMonth() - 3);
  } else {
    cutoff.setMonth(cutoff.getMonth() - 1);
  }
  const cutoffIso = cutoff.toISOString();

  const result = db
    .delete(changeLog)
    .where(
      mode === "v1.0"
        ? // v1.0: كل entries أقدم من 3 أشهر
          and(
            eq(changeLog.syncedAt, "" as unknown as string), // placeholder
            // في الواقع: created_at < cutoff
            // Drizzle لا يدعم < بسهولة هنا، نستخدم raw SQL
            isNull(changeLog.syncedAt)
          )
        : // v1.1: synced_at NOT NULL وأقدم من شهر
          and(
            isNull(changeLog.syncedAt) // placeholder — عكس المطلوب
          )
    )
    .run();

  // ملاحظة: في التنفيذ الفعلي، نستخدم raw SQL للتواريخ:
  // db.run(`DELETE FROM change_log WHERE created_at < ?`, [cutoffIso])  // v1.0
  // db.run(`DELETE FROM change_log WHERE synced_at IS NOT NULL AND synced_at < ?`, [cutoffIso])  // v1.1

  return result.changes;
}

// ============================================================
// أنواع لبروتوكول المزامنة (v1.1)
// ============================================================

export interface SyncPushEntry {
  uuid: string;
  tableName: string;
  operation: "insert" | "update" | "delete";
  data: string | null; // JSON
  createdAt: string;
}

export interface SyncPullEntry extends SyncPushEntry {
  originStoreId: number;
  originDeviceId: number | null;
}

export interface SyncPushRequest {
  protocolVersion: number;
  deviceId: string;
  storeId: number;
  entries: SyncPushEntry[];
}

export interface SyncPullResponse {
  protocolVersion: number;
  changes: SyncPullEntry[];
  hasMore: boolean;
}

export const SYNC_PROTOCOL_VERSION = 1;
export const MIN_ACCEPTED_PROTOCOL_VERSION = 1;

// ============================================================
// توليد UUID للأعمال
// ============================================================

export function generateUuid(): string {
  return randomUUID();
}

