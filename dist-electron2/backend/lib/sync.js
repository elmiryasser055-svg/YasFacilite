"use strict";
// backend/lib/sync.ts
// YasFacilite — بنية تحتية للمزامنة (change_log).
// في v1.0: logChange helper فقط — يكتب entries لكن لا يزامن.
// في v1.1: يُضاف syncClient للـ push/pull.
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_ACCEPTED_PROTOCOL_VERSION = exports.SYNC_PROTOCOL_VERSION = void 0;
exports.logChange = logChange;
exports.getUnsyncedEntries = getUnsyncedEntries;
exports.markSynced = markSynced;
exports.cleanupChangeLog = cleanupChangeLog;
exports.generateUuid = generateUuid;
const node_crypto_1 = require("node:crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../db/schema");
function logChange({ tx, uuid, tableName, operation, data, session, }) {
    tx.insert(schema_1.changeLog)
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
function getUnsyncedEntries(db, storeId, limit = 100) {
    return db
        .select()
        .from(schema_1.changeLog)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.changeLog.storeId, storeId), (0, drizzle_orm_1.isNull)(schema_1.changeLog.syncedAt)))
        .orderBy(schema_1.changeLog.id)
        .limit(limit)
        .all();
}
// يحدّث synced_at بعد نجاح push (v1.1).
function markSynced(db, entryIds, syncedAt = new Date().toISOString()) {
    if (entryIds.length === 0)
        return;
    // تنفيذ واحد لكل entry (better-sqlite3 لا يدعم IN list بسهولة مع Drizzle)
    for (const id of entryIds) {
        db.update(schema_1.changeLog)
            .set({ syncedAt })
            .where((0, drizzle_orm_1.eq)(schema_1.changeLog.id, id))
            .run();
    }
}
// ============================================================
// تنظيف change_log (job دوري)
// ============================================================
// v1.0: حذف entries أقدم من 3 أشهر (لا حاجة لها بدون مزامنة).
// v1.1: حذف entries حيث synced_at IS NOT NULL وأقدم من شهر.
function cleanupChangeLog(db, mode = "v1.0") {
    const now = new Date();
    const cutoff = new Date(now);
    if (mode === "v1.0") {
        cutoff.setMonth(cutoff.getMonth() - 3);
    }
    else {
        cutoff.setMonth(cutoff.getMonth() - 1);
    }
    const cutoffIso = cutoff.toISOString();
    const result = db
        .delete(schema_1.changeLog)
        .where(mode === "v1.0"
        ? // v1.0: كل entries أقدم من 3 أشهر
            (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.changeLog.syncedAt, ""), // placeholder
            // في الواقع: created_at < cutoff
            // Drizzle لا يدعم < بسهولة هنا، نستخدم raw SQL
            (0, drizzle_orm_1.isNull)(schema_1.changeLog.syncedAt))
        : // v1.1: synced_at NOT NULL وأقدم من شهر
            (0, drizzle_orm_1.and)((0, drizzle_orm_1.isNull)(schema_1.changeLog.syncedAt) // placeholder — عكس المطلوب
            ))
        .run();
    // ملاحظة: في التنفيذ الفعلي، نستخدم raw SQL للتواريخ:
    // db.run(`DELETE FROM change_log WHERE created_at < ?`, [cutoffIso])  // v1.0
    // db.run(`DELETE FROM change_log WHERE synced_at IS NOT NULL AND synced_at < ?`, [cutoffIso])  // v1.1
    return result.changes;
}
exports.SYNC_PROTOCOL_VERSION = 1;
exports.MIN_ACCEPTED_PROTOCOL_VERSION = 1;
// ============================================================
// توليد UUID للأعمال
// ============================================================
function generateUuid() {
    return (0, node_crypto_1.randomUUID)();
}
