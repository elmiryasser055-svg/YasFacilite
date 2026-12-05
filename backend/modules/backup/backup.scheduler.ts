// backend/modules/backup/backup.scheduler.ts
// YasFacilite — مُجدوِل النسخ الاحتياطي التلقائي.
//
// يقرأ إعداد backup.schedule ("off" | "daily" | "weekly") من قاعدة
// الإعدادات (appSettings — نفس المفتاح الذي يحفظه تبويب النسخ في
// الإعدادات عبر settings:set)، وينشئ نسخة app-auto-* تلقائيًا عندما
// ينقضي المدة المحددة (24 ساعة يوميًا / 7 أيام أسبوعيًا) منذ آخر
// نسخة تلقائية.
//
// المبدأ:
//   - فحص دوري كل 15 دقيقة + فحص أول بعد 20 ثانية من الإقلاع، فلا
//     يفوت اليوم المحدد حتى لو فُتح التطبيق لوقت قصير، ولو كان
//     الجهاز مطفأً في الوقت المفترض تُنشأ النسخة عند أول إقلاع بعده.
//   - آخر نسخة تلقائية تُستنتج من أسماء الملفات app-auto-<timestamp>
//     فلا حاجة لمفتاح إضافي في الإعدادات.
//   - كل فحص محصّن بأخطاء: قاعدة غير مهيأة أو مغلقة (أثناء استعادة)
//     أو إعداد مفقود → تخطٍّ صامت ومحاولة في الفحص التالي.

import { logger } from "../../lib/logger";
import { listBackups } from "../../lib/backup";
import { getDb } from "../../lib/db";
import { getSetting } from "../settings/settings.service";
import { createAutoBackup } from "./backup.service";

const CHECK_INTERVAL_MS = 15 * 60 * 1000; // فحص كل 15 دقيقة
const STARTUP_DELAY_MS = 20 * 1000;       // أول فحص بعد 20 ثانية من الإقلاع
const DAY_MS = 24 * 60 * 60 * 1000;

let timer: ReturnType<typeof setInterval> | null = null;

// آخر نسخة تلقائية من أسماء الملفات app-auto-*
// (listBackups مرتبة تنازليًا — الأحدث أولًا، وtimestamp داخل الاسم
// بصيغة ISO تجعل الترتيب المعجمي مطابقًا للترتيب الزمني).
function lastAutoBackupAt(): number | null {
  const autos = listBackups().filter((b) => b.name.startsWith("app-auto-"));
  if (autos.length === 0) return null;
  return autos[0].date.getTime();
}

// فحص واحد: هل حان وقت نسخة تلقائية جديدة؟
async function checkAndRun(): Promise<void> {
  try {
    // القاعدة غير مهيأة أو مغلقة (إقلاع مبكر / أثناء استعادة) — تخطَّ
    getDb();
  } catch {
    return;
  }

  try {
    const schedule = (await getSetting("backup.schedule")) || "off";
    if (schedule !== "daily" && schedule !== "weekly") return;

    const intervalMs = schedule === "daily" ? DAY_MS : 7 * DAY_MS;
    const last = lastAutoBackupAt();
    if (last !== null && Date.now() - last < intervalMs) return;

    const result = await createAutoBackup();
    if (result) {
      logger.info(
        `[backup-scheduler] نسخة تلقائية (${schedule}): ${result.filePath}`
      );
    }
  } catch (err) {
    logger.warn("[backup-scheduler] تعذّر الفحص التلقائي — نُعيد في الفحص التالي", err);
  }
}

// يُستدعى مرة واحدة من main بعد registerAllIpcHandlers
export function startBackupScheduler(): void {
  if (timer) return;
  timer = setInterval(() => {
    void checkAndRun();
  }, CHECK_INTERVAL_MS);
  setTimeout(() => {
    void checkAndRun();
  }, STARTUP_DELAY_MS);
  logger.info("[backup-scheduler] يعمل — فحص دوري كل 15 دقيقة");
}
