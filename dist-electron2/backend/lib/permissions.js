"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHIFT_MANAGER_PERMS = exports.FULL_CASHIER_PERMS = exports.DEFAULT_CASHIER_PERMS = exports.PERMISSIONS = void 0;
exports.getEffectivePermissions = getEffectivePermissions;
exports.sanitizePermissions = sanitizePermissions;
exports.jsonToPermissions = jsonToPermissions;
exports.permissionsToJson = permissionsToJson;
exports.PERMISSIONS = [
    // --- الزبائن ---
    "customers.view",
    "customers.create",
    "customers.update",
    "customers.delete",
    // --- الأجهزة (المنتجات) ---
    "products.view",
    "products.create",
    "products.update",
    "products.delete",
    // --- العقود والبنود ---
    "contracts.view",
    "contracts.create",
    "contracts.update",
    "contracts.delete",
    // --- الأقساط ---
    "debits.view",
    "debits.exportBalayage",
    "debits.importRetour",
    // تقسيم/إلغاء تقسيم الأقساط — حسّاسة (تمس ما يُرسل للبنك)،
    // غير مضمّنة في قوالب الأدوار: المالك يمنحها يدويًا لمن يثق به.
    "debits.split",
    // --- الدفعات النقدية ---
    "payments.view",
    "payments.create",
    // --- التقارير ---
    "reports.view",
    "reports.profitView",
    "reports.costView",
    // --- الإعدادات ---
    "settings.view",
    "settings.update",
    // --- المستخدمون ---
    "users.view",
    "users.manage",
    "users.permissions",
    // --- النسخ الاحتياطي ---
    "backup.export",
    "backup.import",
    // --- المزامنة (v1.1) ---
    "sync.view",
    "sync.manage",
    // --- الطباعة ---
    "print.view",
    // --- الترخيص ---
    "licensing.manage",
];
// ============================================================
// القوالب الجاهزة — Role Templates
// ============================================================
// تُستخدم عند إنشاء مستخدم جديد لتسريع التهيئة.
// المالك يعدّلها لاحقًا لكل مستخدم على حدة.
exports.DEFAULT_CASHIER_PERMS = [
    // الزبائن: عرض + إنشاء + تعديل (لا حذف)
    "customers.view",
    "customers.create",
    "customers.update",
    // الأجهزة: عرض فقط
    "products.view",
    // العقود: عرض + إنشاء + تعديل (لا حذف)
    "contracts.view",
    "contracts.create",
    "contracts.update",
    // الأقساط: عرض + تصدير BALAYAGE (لا استيراد RETOUR، لا تقسيم)
    "debits.view",
    "debits.exportBalayage",
    // الطباعة: عرض وطباعة نموذج PRELEVEMENT
    "print.view",
    // الدفعات: عرض + إنشاء
    "payments.view",
    "payments.create",
    // التقارير: عرض عام فقط (لا أرباح، لا سعر تكلفة)
    "reports.view",
];
exports.FULL_CASHIER_PERMS = [
    // كل ما في DEFAULT_CASHIER +
    ...exports.DEFAULT_CASHIER_PERMS,
    // حذف الزبائن
    "customers.delete",
    // إنشاء + تعديل + حذف الأجهزة
    "products.create",
    "products.update",
    "products.delete",
    // حذف العقود
    "contracts.delete",
    // استيراد RETOUR
    "debits.importRetour",
    // تقارير الأرباح (لا سعر التكلفة)
    "reports.profitView",
];
exports.SHIFT_MANAGER_PERMS = [
    ...exports.FULL_CASHIER_PERMS,
    // إدارة المستخدمين
    "users.view",
    "users.manage",
    // النسخ الاحتياطي
    "backup.export",
    // تقارير سعر التكلفة
    "reports.costView",
];
// ============================================================
// Helpers
// ============================================================
// يحسب الصلاحيات الفعلية لمستخدم.
// owner = كل الصلاحيات. cashier = المخزّنة أو DEFAULT_CASHIER.
function getEffectivePermissions(role, stored) {
    if (role === "owner")
        return [...exports.PERMISSIONS];
    return stored.length > 0 ? stored : [...exports.DEFAULT_CASHIER_PERMS];
}
// ينقّي قراءة الصلاحيات من DB ضد JSON تالف/قديم.
function sanitizePermissions(perms) {
    if (!Array.isArray(perms))
        return [];
    return perms.filter((p) => exports.PERMISSIONS.includes(p));
}
// يحوّل JSON string إلى Permission[].
function jsonToPermissions(json) {
    if (!json)
        return [];
    try {
        return sanitizePermissions(JSON.parse(json));
    }
    catch {
        return [];
    }
}
// يحوّل Permission[] إلى JSON string للتخزين.
function permissionsToJson(perms) {
    return JSON.stringify(perms);
}
