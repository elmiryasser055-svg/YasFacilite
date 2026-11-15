// backend/lib/permissions.ts
// YasFacilite — نظام الصلاحيات الدقيق + القوالب الجاهزة.
// مطابق لـ STANDARDS-ELECTRON-PROJECT.md قسم 4.3.

// ============================================================
// قائمة الصلاحيات — Permission Strings
// ============================================================
// كل صلاحية سلسلة نصية بصيغة module.action.
// owner يتجاوز فحص الصلاحية تلقائيًا (session.role === "owner").

export const PERMISSIONS = [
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

// ============================================================
// القوالب الجاهزة — Role Templates
// ============================================================
// تُستخدم عند إنشاء مستخدم جديد لتسريع التهيئة.
// المالك يعدّلها لاحقًا لكل مستخدم على حدة.

export const DEFAULT_CASHIER_PERMS: Permission[] = [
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
  // الأقساط: عرض + تصدير BALAYAGE (لا استيراد RETOUR)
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

export const FULL_CASHIER_PERMS: Permission[] = [
  // كل ما في DEFAULT_CASHIER +
  ...DEFAULT_CASHIER_PERMS,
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

export const SHIFT_MANAGER_PERMS: Permission[] = [
  ...FULL_CASHIER_PERMS,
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
export function getEffectivePermissions(
  role: "owner" | "cashier",
  stored: Permission[]
): Permission[] {
  if (role === "owner") return [...PERMISSIONS];
  return stored.length > 0 ? stored : [...DEFAULT_CASHIER_PERMS];
}

// ينقّي قراءة الصلاحيات من DB ضد JSON تالف/قديم.
export function sanitizePermissions(perms: unknown): Permission[] {
  if (!Array.isArray(perms)) return [];
  return perms.filter((p): p is Permission =>
    (PERMISSIONS as readonly string[]).includes(p)
  );
}

// يحوّل JSON string إلى Permission[].
export function jsonToPermissions(json: string | null | undefined): Permission[] {
  if (!json) return [];
  try {
    return sanitizePermissions(JSON.parse(json));
  } catch {
    return [];
  }
}

// يحوّل Permission[] إلى JSON string للتخزين.
export function permissionsToJson(perms: Permission[]): string {
  return JSON.stringify(perms);
}

