"use strict";
// backend/modules/licensing/licensing.service.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentLicense = getCurrentLicense;
exports.replaceLicense = replaceLicense;
exports.touchLastSeen = touchLastSeen;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
// ─── Helper: تحقق من توفر DB بدون رمي ───
//    على الأجهزة العميلة (client mode)، DB غير مُهيَّأ. نتجاهل كل عمليات
//    الترخيص بهدوء بدل رمي خطأ يُكسر التطبيق.
function isDbAvailable() {
    try {
        // استدعاء getDb() في try-catch — لو رمى، فالـ DB غير متاح
        (0, db_1.getDb)();
        return true;
    }
    catch {
        return false;
    }
}
function getCurrentLicense() {
    if (!isDbAvailable()) {
        // على الجهاز العميل: لا ترخيص محلي. LicenseGate في client mode
        // يجب أن يتخطّى نفسه (راجع frontend LicenseGate.tsx)، لكن لو
        // somehow وصل لهذا الـ handler، نرجع undefined لتفادي crash.
        return undefined;
    }
    const db = (0, db_1.getDb)();
    return db.select().from(schema_1.licenseTable).get();
}
/** يحذف أي ترخيص سابق ويثبّت الجديد كسجل وحيد حالي */
function replaceLicense(row) {
    if (!isDbAvailable()) {
        // على الجهاز العميل: تخطّي بهدوء. العميل لا يجب أن يفعّل ترخيصه الخاص
        // (الترخيص يحمي المتجر ككل عبر الخادم). لو somehow وصله طلب تفعيل،
        // نتجاهله.
        return;
    }
    const db = (0, db_1.getDb)();
    db.delete(schema_1.licenseTable).run();
    db.insert(schema_1.licenseTable).values(row).run();
}
function touchLastSeen(id, nowIso) {
    if (!isDbAvailable()) {
        // على الجهاز العميل: تخطّي بهدوء.
        return;
    }
    const db = (0, db_1.getDb)();
    db.update(schema_1.licenseTable).set({ lastSeenAt: nowIso }).where((0, drizzle_orm_1.eq)(schema_1.licenseTable.id, id)).run();
}
