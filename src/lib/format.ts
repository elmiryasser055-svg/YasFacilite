// frontend/src/lib/format.ts
// YasFacilite — دوال تنسيق العرض (العملة، الأرقام، التواريخ، الأحجام).

import { toDisplay } from "./date";
import type { InstallmentStatus } from "../types";

// ============================================================
// العملة — الدينار الجزائري
// ============================================================
// التنسيق الافتراضي: "12 000,00 DA" (فرعي فرنسي مع فاصلة عشرية).
// في الواجهة العربية نُبقي الأرقام باللاتيني (متّفق عليه في الجزائر).

const DZD_FORMATTER = new Intl.NumberFormat("fr-DZ", {
  style: "decimal",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatDzd(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${DZD_FORMATTER.format(value)} DA`;
}

// نسخة بدون الكسور (للملخصات والمجاميع الكبيرة).
export function formatDzdInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("fr-DZ").format(Math.round(value))} DA`;
}

// ============================================================
// الأعداد
// ============================================================
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("fr-DZ").format(value);
}

// ============================================================
// التواريخ
// ============================================================
// من ISO → dd/mm/yyyy للعرض.
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return toDisplay(fromIsoSafe(iso));
  } catch {
    return iso;
  }
}

// من ISO كامل (ISO timestamp) → dd/mm/yyyy hh:mm.
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function fromIsoSafe(iso: string): Date {
  // يدعم yyyy-mm-dd و yyyy-mm-ddTHH:mm:ss... (نأخذ التاريخ فقط)
  const datePart = iso.slice(0, 10);
  const d = new Date(datePart);
  if (Number.isNaN(d.getTime())) throw new Error("invalid");
  return d;
}

// ============================================================
// الأحجام (للنسخ الاحتياطي والمزامنة)
// ============================================================
// ⚠️ الإصلاح: كان المؤشر يُحسب بـ log10 بدل log1024 فتتجاوز i حدود
// مصفوفة الوحدات (units[i] === undefined) لكل حجم ≥ 1KB تقريبًا،
// وكان عمود «الحجم» في تبويبة النسخ الاحتياطي يعرض "undefined".
export function formatBytes(bytes: number): string {
  // قيمة غير صالحة (undefined/NaN/سالب) → "0 B" بدل "NaN undefined"
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  // أساس 1024 (وليس 10) + تقييد المؤشر داخل المصفوفة
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const v = bytes / Math.pow(1024, i);
  // بايتات بأعداد صحيحة، والباقي بخانة عشرية واحدة فوق 100
  const digits = i === 0 || v >= 100 ? 0 : 1;
  return `${v.toFixed(digits)} ${units[i]}`;
}

// ============================================================
// حالات القسط — ألوان/أيقونات موحّدة
// ============================================================
// تُرجع مفتاح i18n وbadge color class. تستعملها DataTable وغيرها.
export interface StatusMeta {
  i18nKey: string;
  badgeClass: string;          // .yc-badge-* class
}

export function getInstallmentStatusMeta(
  status: InstallmentStatus
): StatusMeta {
  switch (status) {
    case "pending":
      return { i18nKey: "debits.status.pending", badgeClass: "yc-badge-amber" };
    case "deducted":
      return { i18nKey: "debits.status.deducted", badgeClass: "yc-badge-green" };
    case "rejected":
      return { i18nKey: "debits.status.rejected", badgeClass: "yc-badge-red" };
    case "opposition":
      return { i18nKey: "debits.status.opposition", badgeClass: "yc-badge-red" };
    case "account_closed":
      return { i18nKey: "debits.status.account_closed", badgeClass: "yc-badge-red" };
    case "manual_paid":
      return { i18nKey: "debits.status.manual_paid", badgeClass: "yc-badge-blue" };
    case "stopped":
      return { i18nKey: "debits.status.stopped", badgeClass: "yc-badge-coral" };
    default:
      return { i18nKey: "common.unknown", badgeClass: "yc-badge-blue" };
  }
}

// ============================================================
// توليد رقم إيصال (للعرض فقط — الـ backend هو من يُولّد الفعلي)
// ============================================================
export function generateReceiptPreview(storeId: number): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `REC-${year}-${storeId}-${random}`;
}
