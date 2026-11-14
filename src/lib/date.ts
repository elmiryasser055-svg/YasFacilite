// frontend/src/lib/date.ts
// YasFacilite — دوال التواريخ لخطة الأقساط (مرآة لـ backend/lib/dateUtils.ts).
//
// الهدف: تكرار منطق الـ backend على الـ client للمعاينة الفورية لجدول
// الأقساط قبل حفظ العقد (يحسب DDebut → DFin + تواريخ الاستحقاق).
// يجب أن تبقى هذه الدوال متطابقة مع نسخة الـ backend تمامًا.

import {
  addMonths,
  endOfMonth,
  format,
  parse,
  isValid,
} from "date-fns";

// ============================================================
// الصيغ
// ============================================================
// DB: ISO 8601 (yyyy-mm-dd). الواجهة والتصدير: dd/mm/yyyy.

export const ISO_FORMAT = "yyyy-MM-dd";
export const DISPLAY_FORMAT = "dd/MM/yyyy";

// ============================================================
// تحويلات أساسية
// ============================================================

export function fromIso(iso: string): Date {
  return parse(iso, ISO_FORMAT, new Date());
}

export function toIso(date: Date): string {
  return format(date, ISO_FORMAT);
}

export function toDisplay(date: Date): string {
  return format(date, DISPLAY_FORMAT);
}

export function fromDisplay(display: string): Date | null {
  const parsed = parse(display, DISPLAY_FORMAT, new Date());
  return isValid(parsed) ? parsed : null;
}

// today بصيغة ISO — مفيد لقيم افتراضية في النماذج.
export function todayIso(): string {
  return toIso(new Date());
}

// ============================================================
// خطة الأقساط — الدوال الحرجة (مطابقة لـ backend)
// ============================================================

// يحسب DFin = DDebut + (Nbr echeance − 1) أشهر.
// قاعدة فبراير ليوم 30: يُستخدم آخر يوم في الشهر (28/29).
export function computeDFin(
  ddebut: Date,
  nbrEcheance: number,
  jourPrel: 10 | 30
): string {
  let dfin = addMonths(ddebut, nbrEcheance - 1);
  if (jourPrel === 30 && dfin.getMonth() === 1) {
    // فبراير = month index 1
    dfin = endOfMonth(dfin);
  }
  return toDisplay(dfin);
}

// يولّد تواريخ استحقاق الأقساط (N تاريخ).
// كل قسط = ddebut + i أشهر (i = 0..N-1) مع تعديل فبراير ليوم 30.
export function generateDueDates(
  ddebut: Date,
  nbrEcheance: number,
  jourPrel: 10 | 30
): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < nbrEcheance; i++) {
    let dueDate = addMonths(ddebut, i);
    if (jourPrel === 30 && dueDate.getMonth() === 1) {
      dueDate = endOfMonth(dueDate);
    }
    dates.push(dueDate);
  }
  return dates;
}

export function getMonthYear(date: Date): { month: number; year: number } {
  return {
    month: date.getMonth() + 1, // 1-based
    year: date.getFullYear(),
  };
}

export function isSameMonthYear(a: Date, b: Date): boolean {
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}

// ============================================================
// تطبيع CCP (مطابق لـ backend)
// ============================================================

export function normalizeCcp(ccp: string): string {
  return ccp.replace(/^0+/, "") || "0";
}

export function padCcp(ccp: string): string {
  const cleaned = ccp.replace(/\D/g, "");
  return cleaned.padStart(10, "0");
}
