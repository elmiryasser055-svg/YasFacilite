// backend/lib/dateUtils.ts
// YasFacilite — دوال التواريخ لخطة الأقساط.
// مطابق لـ FileAnalysis.md قسم 1.3 (صيغة DFin مؤكدة).

import {
  addMonths,
  endOfMonth,
  format,
  parse,
  isValid,
} from "date-fns";
import { ar } from "date-fns/locale";

// ============================================================
// صيغة التواريخ
// ============================================================

// التخزين في DB: ISO 8601 (text).
// العرض في الواجهة: dd/mm/yyyy (متّفق عليه في الجزائر).
// التصدير في ETAT BALAYAGE: dd/mm/yyyy (نص).

export const ISO_FORMAT = "yyyy-MM-dd";
export const DISPLAY_FORMAT = "dd/MM/yyyy";
// النموذج الرسمي DEMANDE DE PRELEVEMENT يستعمل dd-mm-yyyy (شرطة).
export const DISPLAY_DASH_FORMAT = "dd-MM-yyyy";

// ============================================================
// تحويلات
// ============================================================

// ISO string → Date
export function fromIso(iso: string): Date {
  return parse(iso, ISO_FORMAT, new Date());
}

// Date → ISO string (للتخزين)
export function toIso(date: Date): string {
  return format(date, ISO_FORMAT);
}

// Date → display string (dd/mm/yyyy للعرض والتصدير)
export function toDisplay(date: Date): string {
  return format(date, DISPLAY_FORMAT);
}

// Date → display string بصيغة dd-mm-yyyy (للنموذج الرسمي المطبوع).
// النموذج الأصلي EtatDemandePrelev1.rtf يستعمل الشرطة (مثال: 22-04-2023).
export function toDisplayDash(date: Date): string {
  return format(date, DISPLAY_DASH_FORMAT);
}

// display string (dd/mm/yyyy) → Date (للاستيراد من RETOUR)
export function fromDisplay(display: string): Date | null {
  const parsed = parse(display, DISPLAY_FORMAT, new Date());
  return isValid(parsed) ? parsed : null;
}

// ============================================================
// خطة الأقساط — الدوال الحرجة
// ============================================================

// يحسب DFin = DDebut + (Nbr echeance - 1) أشهر.
// قاعدة فبراير: إذا كان jourPrel=30 والشهر فبراير، يُستخدم آخر يوم (28/29).
// مؤكد بالكود (analyze_corrected.py — 15/15 صف تطابق).
export function computeDFin(
  ddebut: Date,
  nbrEcheance: number,
  jourPrel: 10 | 30
): string {
  let dfin = addMonths(ddebut, nbrEcheance - 1);
  // قاعدة فبراير ليوم 30
  if (jourPrel === 30 && dfin.getMonth() === 1) {
    // فبراير = month index 1
    dfin = endOfMonth(dfin);
  }
  return toDisplay(dfin);
}

// يولّد تواريخ استحقاق الأقساط (N تاريخ).
// كل قسط = ddebut + i أشهر (i = 0..N-1).
// مع تعديل فبراير ليوم 30.
export function generateDueDates(
  ddebut: Date,
  nbrEcheance: number,
  jourPrel: 10 | 30
): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < nbrEcheance; i++) {
    let dueDate = addMonths(ddebut, i);
    // قاعدة فبراير ليوم 30
    if (jourPrel === 30 && dueDate.getMonth() === 1) {
      dueDate = endOfMonth(dueDate);
    }
    dates.push(dueDate);
  }
  return dates;
}

// يستخرج الشهر (1-12) والسنة من تاريخ.
export function getMonthYear(date: Date): { month: number; year: number } {
  return {
    month: date.getMonth() + 1, // 1-based
    year: date.getFullYear(),
  };
}

// يطابق شهر/سنة بين تاريخين (للـ RETOUR matching).
export function isSameMonthYear(a: Date, b: Date): boolean {
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}

// ============================================================
// تطبيع CCP
// ============================================================

// يزيل الأصفار البادئة من CCP للبحث السريع.
export function normalizeCcp(ccp: string): string {
  return ccp.replace(/^0+/, "") || "0";
}

// يضمن أن CCP مكوّن من 10 أرقام بأصفار بادئة.
export function padCcp(ccp: string): string {
  const cleaned = ccp.replace(/\D/g, "");
  return cleaned.padStart(10, "0");
}

