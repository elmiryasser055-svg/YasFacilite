// frontend/src/types/enums.ts
// YasFacilite — جميع أنواع التعداد المستخرجة من db/schema.ts.
// مرآة دقيقة للـ enums المعرّفة في Drizzle schema.

// ============================================================
// الأدوار
// ============================================================
export type Role = "owner" | "cashier";

// ============================================================
// حالات العقد / البند
// ============================================================
export type ContractStatus = "active" | "completed" | "cancelled";

// ============================================================
// حالات القسط
// ============================================================
// - pending:      لم يُقتطع بعد
// - deducted:     مقتطع بنجاح
// - rejected:     مرفوض
// - opposition:   معارضة
// - account_closed: حساب مغلق
// - manual_paid:   دفع نقدي بديل
export type InstallmentStatus =
  | "pending"
  | "deducted"
  | "rejected"
  | "opposition"
  | "account_closed"
  | "manual_paid";

// ============================================================
// طرق الدفع (للدفعات النقدية)
// ============================================================
export type PaymentMethod = "cash" | "check" | "transfer" | "other";

// ============================================================
// يوم الاقتطاع — فئتان فقط (10 / 30)
// ============================================================
export type JourPrel = 10 | 30;

// ============================================================
// عملية المزامنة (change_log)
// ============================================================
export type SyncOperation = "insert" | "update" | "delete";

// ============================================================
// وضع التشغيل — standalone فقط في v1.0
// ============================================================
export type OperatingMode = "standalone" | "server" | "client";

// ============================================================
// حالة الترخيص (من licensing.controller)
// ============================================================
export type LicenseState =
  | "NOT_ACTIVATED"
  | "ACTIVE"
  | "EXPIRED"
  | "TAMPERED";

export interface LicenseStatusActive {
  state: "ACTIVE";
  clientName: string;
  expiresAt: string;
  daysLeft: number;
}
export interface LicenseStatusExpired {
  state: "EXPIRED";
  clientName: string;
  expiresAt: string;
}
export interface LicenseStatusOther {
  state: "NOT_ACTIVATED" | "TAMPERED";
}
export type LicenseStatus =
  | LicenseStatusActive
  | LicenseStatusExpired
  | LicenseStatusOther;

// ============================================================
// اللغة والثيم
// ============================================================
export type Language = "ar" | "fr";
export type Theme = "light" | "dark";

// ============================================================
// نتيجة IPC — مغلف موحّد لكل استدعاءات backend
// ============================================================
// كل IPC handler ملفوف بـ withErrorHandling يرجع هذا الشكل.
export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

// ============================================================
// استجابة مُقسّمة (paginated) من search endpoints
// ============================================================
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ============================================================
// نتيجة استيراد RETOUR
// ============================================================
export interface RetourImportResult {
  matched: number;
  deducted: number;
  accountClosed: number;
  opposition: number;
  rejected: number;
  unmatched: number;
  parseErrors: number;
}
