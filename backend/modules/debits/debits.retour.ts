// backend/modules/debits/debits.retour.ts
// استيراد ملف RETOUR ومطابقة الأقساط.
// [تقسيم الاقتطاع] المطابقة بالكومبو الثلاثي (CCP + Amount + Month/Year)
// لا تزال أساسها، لكن مع استهلاك واحد لواحد لأجزاء التقسيم:
// أجزاء القسط الواحد تتطابق جميعها مع نفس سطر RETOUR (نفس CCP والمبلغ
// والشهر)، فلو أبقينا سلوك "حدّث كل المطابقات" لأدى سطر RETOUR واحد
// إلى اقتطاع الأجزاء الأربعة معًا. الآن: إذا كان أحد المطابقات جزء
// تقسيم نستهلك جزءًا واحدًا فقط (الأدنى splitIndex أولًا)، وبقية
// أسطر RETOUR المكررة تستهلك أجزاء متتالية.

import fs from "node:fs";
import { eq, and } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { installments } from "../../../db/schema";
import { logChange } from "../../lib/sync";
import { NotFoundError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type { ImportRetourInput } from "./debits.schema";

export async function importRetourFile(
  input: ImportRetourInput,
  session: Session
) {
  const db = getDb();

  // قراءة الملف
  if (!fs.existsSync(input.filePath)) {
    throw new NotFoundError("ملف RETOUR غير موجود.");
  }

  const content = fs.readFileSync(input.filePath, "utf-8");
  // الحد الأدنى 61 حرفًا: CCP (10) + Name (27) + Amount (14) + Date (10).
  // هذا يسمح بمرور أسطر 81 و 83 (التي كان يرفضها parseRetourLine القديم)
  // إلى المعالجة. Reference اختياري — يُقبَل من الموضع 71 حتى نهاية السطر.
  const lines = content.split("\n").filter((l) => l.trim().length >= 61);

  const result = {
    matched: 0,
    deducted: 0,
    accountClosed: 0,
    opposition: 0,
    rejected: 0,
    unmatched: 0,
    parseErrors: 0,
    // تفاصيل كل قسط مُحدَّث — تُعرض في نافذة ملخص الاستيراد
    // (الزبائن المقتطع منهم + الحالات التي تحتاج متابعة).
    customers: [] as Array<{
      installmentId: number;
      customerName: string;
      customerCcp: string;
      customerCcpKey: string;
      amount: number;
      dueDate: string;
      reference: string;
      status: "deducted" | "account_closed" | "opposition" | "rejected";
      splitIndex?: number;
      splitTotal?: number;
      processedDate: string;
    }>,
  };

  // نسخة احتياطية قبل الاستيراد
  const { backupDatabase } = await import("../../lib/backup");
  const dbPath = process.env.DB_PATH || "";
  if (dbPath) {
    backupDatabase(dbPath, "before-retour-import");
  }

  for (const line of lines) {
    const parsed = parseRetourLine(line);
    if (!parsed) {
      result.parseErrors++;
      continue;
    }

    // المطابقة بالكومبو الثلاثي: CCP + Amount + Month/Year
    // (القسم 7.5 — اكتشاف حرج 2: مراجع RETOUR لا تطابق ETAT BALAYAGE،
    // فلا تطابق بالمرجع. Reference في RETOUR يُخزَّن للمرجعية فقط).
    const pendingInstallments = db
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.storeId, session.storeId),
          eq(installments.customerCcpSnapshot, parsed.ccp),
          eq(installments.amount, parsed.amount),
          eq(installments.dueMonth, parsed.month),
          eq(installments.dueYear, parsed.year),
          eq(installments.status, "pending")
        )
      )
      .all();

    if (pendingInstallments.length === 0) {
      result.unmatched++;
      continue;
    }

    // [تقسيم الاقتطاع] استهلاك واحد لواحد لأجزاء التقسيم.
    // إذا كان أحد المطابقات جزء تقسيم → نحدّث جزءًا واحدًا فقط لكل سطر
    // (الأدنى splitIndex ثم الأدنى id)، فأسطر RETOUR المتكررة تستهلك
    // الأجزاء تباعًا. المطابقات العادية (بلا تقسيم) تبقى على السلوك القديم.
    const partMatches = pendingInstallments.filter(
      (i) => i.splitParentId != null
    );
    const targets =
      partMatches.length > 0
        ? [
            partMatches.sort(
              (a, b) =>
                (a.splitIndex ?? 0) - (b.splitIndex ?? 0) || a.id - b.id
            )[0],
          ]
        : pendingInstallments;

    // إذا تطابق عدة أقساط (نفس CCP + مبلغ + شهر):
    // - إذا كلها نفس الحالة → حدّثها جميعًا
    // - إذا حالات مختلفة → علّمها للمراجعة (نحدّث بالحالة الأكثر شيوعًا)
    for (const inst of targets) {
      db.update(installments)
        .set({
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
          processedDate: parsed.dateStr,
          updatedAt: new Date().toISOString(),
          version: inst.version + 1,
        })
        .where(eq(installments.id, inst.id))
        .run();

      logChange({
        tx: db,
        uuid: inst.uuid,
        tableName: "installments",
        operation: "update",
        data: {
          ...inst,
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
        },
        session,
      });

      result.matched++;
      // بيانات القسط المُحدَّث للعرض التفصيلي في نافذة الملخص — من
      // الـ snapshots المحفوظة على القسط (نفسها التي تعرضها القائمة).
      result.customers.push({
        installmentId: inst.id,
        customerName: inst.customerNameSnapshot,
        customerCcp: inst.customerCcpSnapshot,
        customerCcpKey: inst.customerCcpKeySnapshot,
        amount: inst.amount,
        dueDate: inst.dueDate,
        reference: inst.reference,
        status: parsed.status,
        splitIndex: inst.splitIndex ?? undefined,
        splitTotal: inst.splitTotal ?? undefined,
        processedDate: parsed.dateStr,
      });
      switch (parsed.status) {
        case "deducted":
          result.deducted++;
          break;
        case "account_closed":
          result.accountClosed++;
          break;
        case "opposition":
          result.opposition++;
          break;
        case "rejected":
          result.rejected++;
          break;
      }
    }
  }

  logger.info(
    `[debits] استيراد RETOUR: matched=${result.matched}, unmatched=${result.unmatched}, errors=${result.parseErrors}`
  );

  return result;
}

// ============================================================
// parseRetourLine — تحليل سطر RETOUR (متسامح مع أطوال 81/82/83)
// ============================================================

interface ParsedRetourLine {
  ccp: string;
  amount: number;
  month: number;
  year: number;
  dateStr: string;
  reference: string;
  status: "deducted" | "account_closed" | "opposition" | "rejected";
}

// حرف الحالة في ملف RETOUR (الموضع 71 بالعدّ من الصفر)
const RETOUR_STATUS_MAP: Record<string, ParsedRetourLine["status"]> = {
  "0": "deducted",       // مقتطع
  "1": "rejected",       // مرفوض بعد انتهاء فترة المسح
  "2": "opposition",     // حساب في حالة معارضة
  "5": "account_closed", // حساب مغلق
};

// ============================================================
// parseRetourLine — تحليل سطر RETOUR بحسب الأعمدة الثابتة
// ============================================================
// البنية (بالعدّ من الصفر):
//   [0:10]   CCP الزبون (10 أرقام)
//   [10:37]  الاسم (27)
//   [37:51]  المبلغ (14: 11 صحيح + نقطة + 2 عشري)
//   [51:61]  تاريخ الاقتطاع dd/mm/yyyy (10)
//   [61:71]  CCP المؤسسة (10) — غير مستخدم في المطابقة
//   [71]     حالة الاقتطاع: 0 / 1 / 2 / 5
//   [72:74]  عدد أيام المسح (2)
//   [74:]    المرجع (حتى 20 حرفًا، متغيّر الطول)
function parseRetourLine(rawLine: string): ParsedRetourLine | null {
  const line = rawLine.replace(/\r$/, "");

  // الحد الأدنى: حتى حرف الحالة ورقمي أيام المسح (74 حرفًا)
  if (line.length < 74) return null;

  const ccp = line.substring(0, 10).trim();
  const amountStr = line.substring(37, 51).trim();
  const dateStr = line.substring(51, 61).trim();
  const statusChar = line.charAt(71);
  const reference = line.substring(74).trim();

  // CCP: 10 أرقام
  if (!/^\d{10}$/.test(ccp)) return null;

  // المبلغ
  const amount = parseFloat(amountStr);
  if (isNaN(amount)) return null;

  // التاريخ dd/mm/yyyy
  const dateParts = dateStr.split("/");
  if (dateParts.length !== 3) return null;

  const day = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10);
  const year = parseInt(dateParts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  if (day < 1 || day > 31) return null;
  if (month < 1 || month > 12) return null;

  // الحالة: من الحرف في الموضع 71، وأي قيمة أخرى تُعدّ خطأ تحليل
  const status = RETOUR_STATUS_MAP[statusChar];
  if (!status) return null;

  return { ccp, amount, month, year, dateStr, reference, status };
}
