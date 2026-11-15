// backend/modules/licensing/licensing.service.ts

import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { licenseTable } from "../../../db/schema";

export interface LicenseRow {
  id: number;
  licenseKey: string;
  clientId: string;
  clientName: string;
  activatedAt: string;
  expiresAt: string;
  lastSeenAt: string;
}

// ─── Helper: تحقق من توفر DB بدون رمي ───
//    على الأجهزة العميلة (client mode)، DB غير مُهيَّأ. نتجاهل كل عمليات
//    الترخيص بهدوء بدل رمي خطأ يُكسر التطبيق.

function isDbAvailable(): boolean {
  try {
    // استدعاء getDb() في try-catch — لو رمى، فالـ DB غير متاح
    getDb();
    return true;
  } catch {
    return false;
  }
}

export function getCurrentLicense(): LicenseRow | undefined {
  if (!isDbAvailable()) {
    // على الجهاز العميل: لا ترخيص محلي. LicenseGate في client mode
    // يجب أن يتخطّى نفسه (راجع frontend LicenseGate.tsx)، لكن لو
    // somehow وصل لهذا الـ handler، نرجع undefined لتفادي crash.
    return undefined;
  }
  const db = getDb();
  return db.select().from(licenseTable).get();
}

/** يحذف أي ترخيص سابق ويثبّت الجديد كسجل وحيد حالي */
export function replaceLicense(row: Omit<LicenseRow, "id">): void {
  if (!isDbAvailable()) {
    // على الجهاز العميل: تخطّي بهدوء. العميل لا يجب أن يفعّل ترخيصه الخاص
    // (الترخيص يحمي المتجر ككل عبر الخادم). لو somehow وصله طلب تفعيل،
    // نتجاهله.
    return;
  }
  const db = getDb();
  db.delete(licenseTable).run();
  db.insert(licenseTable).values(row).run();
}

export function touchLastSeen(id: number, nowIso: string): void {
  if (!isDbAvailable()) {
    // على الجهاز العميل: تخطّي بهدوء.
    return;
  }
  const db = getDb();
  db.update(licenseTable).set({ lastSeenAt: nowIso }).where(eq(licenseTable.id, id)).run();
}

