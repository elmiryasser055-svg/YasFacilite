
// frontend/src/lib/permissions.ts
// YasFacilite — نسخة client-side من نظام الصلاحيات (مرآة لـ backend/lib/permissions.ts).
// تُستعمل في الـ frontend لإخفاء/إظهار العناصر حسب صلاحية المستخدم الحالي.

// قائمة الصلاحيات (نفس الترتيب في backend/lib/permissions.ts)
export const PERMISSIONS = [
  // الزبائن
  "customers.view",
  "customers.create",
  "customers.update",
  "customers.delete",
  // الأجهزة
  "products.view",
  "products.create",
  "products.update",
  "products.delete",
  // العقود والبنود
  "contracts.view",
  "contracts.create",
  "contracts.update",
  "contracts.delete",
  // الأقساط
  "debits.view",
  "debits.exportBalayage",
  "debits.importRetour",
  // الدفعات النقدية
  "payments.view",
  "payments.create",
  // التقارير
  "reports.view",
  "reports.profitView",
  "reports.costView",
  // الإعدادات
  "settings.view",
  "settings.update",
  // المستخدمون
  "users.view",
  "users.manage",
  "users.permissions",
  // النسخ الاحتياطي
  "backup.export",
  "backup.import",
  // المزامنة (v1.1)
  "sync.view",
  "sync.manage",
  // الطباعة
  "print.view",
  // الترخيص
  "licensing.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type Role = "owner" | "cashier";

// القوالب الجاهزة (مرآة للـ backend)
export const DEFAULT_CASHIER_PERMS: Permission[] = [
  "customers.view",
  "customers.create",
  "customers.update",
  "products.view",
  "contracts.view",
  "contracts.create",
  "contracts.update",
  "debits.view",
  "debits.exportBalayage",
  "print.view",
  "payments.view",
  "payments.create",
  "reports.view",
];

export const FULL_CASHIER_PERMS: Permission[] = [
  ...DEFAULT_CASHIER_PERMS,
  "customers.delete",
  "products.create",
  "products.update",
  "products.delete",
  "contracts.delete",
  "debits.importRetour",
  "reports.profitView",
];

export const SHIFT_MANAGER_PERMS: Permission[] = [
  ...FULL_CASHIER_PERMS,
  "users.view",
  "users.manage",
  "backup.export",
  "reports.costView",
];

// ============================================================
// Helpers
// ============================================================

export function getEffectivePermissions(
  role: Role,
  stored: Permission[]
): Permission[] {
  if (role === "owner") return [...PERMISSIONS];
  return stored.length > 0 ? stored : [...DEFAULT_CASHIER_PERMS];
}

// doesUserHave — الفحص الموحّد.
// owner يتجاوز كل فحص.
export function hasPermission(
  role: Role,
  permissions: Permission[] | string[],
  perm: Permission | string
): boolean {
  if (role === "owner") return true;
  return permissions.includes(perm as Permission);
}

// doesUserHaveAny — يكفي امتلاك واحدة من القائمة.
export function hasAnyPermission(
  role: Role,
  permissions: Permission[] | string[],
  perms: Array<Permission | string>
): boolean {
  if (role === "owner") return true;
  return perms.some((p) => permissions.includes(p as Permission));
}

// doesUserHaveAll — يجب امتلاكها كلها.
export function hasAllPermissions(
  role: Role,
  permissions: Permission[] | string[],
  perms: Array<Permission | string>
): boolean {
  if (role === "owner") return true;
  return perms.every((p) => permissions.includes(p as Permission));
}
