// scripts/seed-retour.ts
// YasFacilite — مولّد ملف RETOUR تجريبي يحاكي استيراد اقتطاعات من البنك.
//
// يقرأ الأقساط PENDING من DB ويولّد سطور RETOUR مطابقة لها بتنسيق
// 82 حرف ثابت (مطابق لـ parseRetourLine في backend/services/debits.ts).
//
// التنسيق (موضع ثابت):
//   0-10:   CCP زبون (10 chars, zero-padded)
//   10-37: اسم أو كلمة حالة (27 chars)
//           - اسم عادي             → deducted
//           - "REJET"              → rejected
//           - "OPPOSITION"         → opposition
//           - "COMPTE CLOTURE"     → account_closed
//   37-51:  المبلغ (14 chars, parseFloat)
//   51-61:  التاريخ dd/mm/yyyy (10 chars) — month/year للمطابقة
//   61-71:  CCP المحل (10 chars, غير مستعمل للمطابقة)
//   71-82:  المرجع (11 chars) — FP{YY}{NNNN}{suffix}
//
// المطابقة في importRetourFile:
//   CCP + Amount + dueMonth + dueYear + status="pending"
//   → يحدّث الحالة + posteReference + processedAt + processedDate
//
// الاستخدام:
//   npm run db:seed:retour
//   (يستدعي: node scripts/seed-electron.js seed-retour.ts)
//
// متغيرات بيئة:
//   DB_PATH=...       — مسار ملف SQLite (افتراضي userData/yasfacilite.sqlite)
//   RETOUR_PATH=...   — مسار ملف RETOUT الناتج (افتراضي ./retour-demo.txt)
//   RETOUR_RATIO=0.7  — نسبة الأقساط PENDING التي سيتم معالجتها (افتراضي 0.7)
//   SEED_TODAY=...    — تاريخ مرجعي (لاستنتاج store CCP)

import "dotenv/config";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// ============================================================
// ثوابت البيئة
// ============================================================

const DB_PATH =
  process.env.DB_PATH ||
  "C:/Users/Hp/AppData/Roaming/yasfacilite/app.sqlite";

const RETOUR_PATH =
  process.env.RETOUR_PATH || "./retour-demo.txt";

// نسبة الأقساط PENDING التي سيتم توليد سطور RETOUR لها (0-1).
// الباقي يبقى pending في DB لاختبار لاحق.
const RETOUR_RATIO = parseFloat(process.env.RETOUR_RATIO || "0.7");

// ============================================================
// أدوات مساعدة
// ============================================================

function pad(obj: unknown, len: number, fill = "0"): string {
  return String(obj)
    .padStart(len, fill)
    .substring(0, len);
}

function padRight(obj: unknown, len: number, fill = " "): string {
  return String(obj).substring(0, len).padEnd(len, fill);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ============================================================
// بناء سطر RETOUR (82 حرف ثابت)
// ============================================================

interface RetourLineSpec {
  ccp: string;          // 10 chars
  nameOrStatus: string; // 27 chars
  amount: number;       // 14 chars
  day: number;
  month: number;
  year: number;
  storeCcp: string;     // 10 chars
  reference: string;    // 11 chars
}

function buildRetourLine(spec: RetourLineSpec): string {
  const ccp = pad(spec.ccp, 10, "0");
  const name = padRight(spec.nameOrStatus, 27, " ");
  const amount = spec.amount.toFixed(2).padStart(14, " ");
  const dateStr = `${String(spec.day).padStart(2, "0")}/${String(spec.month).padStart(2, "0")}/${spec.year}`;
  const storeCcpField = pad(spec.storeCcp, 10, "0");
  const reference = padRight(spec.reference, 11, " ");

  const line = ccp + name + amount + dateStr + storeCcpField + reference;

  // تحقق: يجب أن يكون 82 حرفًا بالضبط
  if (line.length !== 82) {
    console.warn(
      `[seed-retour] ⚠ سطر بطول ${line.length} (متوقع 82): "${line}"`
    );
  }

  return line;
}

// ============================================================
// المنطق الرئيسي
// ============================================================

async function main(): Promise<void> {
  // ضمان UTF-8 على stdout
  try {
    process.stdout.setDefaultEncoding("utf8");
    process.stderr.setDefaultEncoding("utf8");
  } catch {
    // تجاهل
  }

  console.log(`[seed-retour] DB_PATH     = ${DB_PATH}`);
  console.log(`[seed-retour] RETOUR_PATH = ${RETOUR_PATH}`);
  console.log(`[seed-retour] RETOUR_RATIO = ${RETOUR_RATIO}`);
  console.log("");

  // --------------------------------------------------------
  // فتح DB
  // --------------------------------------------------------
  if (!existsSync(DB_PATH)) {
    console.error(
      `[seed-retour] ✗ DB غير موجود: ${DB_PATH}. شغّل seed.ts أولاً.`
    );
    process.exit(1);
  }

  const sqlite = new Database(DB_PATH);
  sqlite.pragma("foreign_keys = ON");

  // --------------------------------------------------------
  // اقرأ CCP المحل (للحقل 61-71)
  // --------------------------------------------------------
  const store = sqlite
    .prepare(`SELECT ccp, ccp_key, name FROM stores LIMIT 1`)
    .get() as { ccp: string; ccp_key: string; name: string } | undefined;

  if (!store) {
    console.error("[seed-retour] ✗ لا يوجد محل في DB. شغّل seed.ts أولاً.");
    sqlite.close();
    process.exit(1);
  }

  const storeCcp = store.ccp;
  console.log(`[seed-retour] store: ${store.name} — CCP ${storeCcp}`);
  console.log("");

  // --------------------------------------------------------
  // اقرأ الأقساط PENDING مع snapshot الزبون
  // --------------------------------------------------------
  // المطابقة في importRetourFile تستعمل:
  //   installments.customerCcpSnapshot  (وليس customer.ccp)
  //   installments.amount
  //   installments.dueMonth / dueYear
  // لذا نقرأ الـ snapshot مباشرة من جدول installments.
  const pendingInstallments = sqlite
    .prepare(
      `SELECT
         id,
         amount,
         due_month,
         due_year,
         reference,
         customer_ccp_snapshot  AS ccp,
         customer_name_snapshot AS customer_name,
         jour_prel
       FROM installments
       WHERE status = 'pending'
       ORDER BY due_date
       LIMIT 500`
    )
    .all() as {
    id: number;
    amount: number;
    due_month: number;
    due_year: number;
    reference: string;
    ccp: string;
    customer_name: string;
    jour_prel: number;
  }[];

  if (pendingInstallments.length === 0) {
    console.log(
      "[seed-retour] لا توجد أقساط pending في DB. شغّل seed.ts أولاً."
    );
    sqlite.close();
    process.exit(0);
  }

  console.log(
    `[seed-retour] ✓ وُجد ${pendingInstallments.length} قسط pending.`
  );

  // --------------------------------------------------------
  // اختر مجموعة للمعالجة
  // --------------------------------------------------------
  const matchCount = Math.floor(pendingInstallments.length * RETOUR_RATIO);
  const toProcess = pendingInstallments.slice(0, matchCount);

  console.log(
    `[seed-retour] سيتم توليد سطور RETOUR لـ ${toProcess.length} قسط (الباقي ${pendingInstallments.length - toProcess.length} يبقى pending).`
  );
  console.log("");

  // --------------------------------------------------------
  // ولّد سطور RETOUR
  // --------------------------------------------------------
  const lines: string[] = [];
  let countDeducted = 0;
  let countRejected = 0;
  let countOpposition = 0;
  let countAccountClosed = 0;

  // توزيع الحالات: 75% deducted, 10% rejected, 8% opposition, 7% account_closed
  for (const inst of toProcess) {
    const roll = Math.random();
    let nameOrStatus: string;
    let statusLabel: string;

    if (roll < 0.75) {
      // اسم الزبون العادي = اقتطاع ناجح
      // الاسم في snapshot هو "اللقب الاسم" — نحوّله لأحرف كبيرة لاتينية
      // لمنع مطابقة كلمات حالة عرضية. الـ parser يستعمل toUpperCase().
      // الاسم العربي لا يحتوي على REJET/OPPOSITION/COMPTE CLOTURE فلا غبار.
      nameOrStatus = inst.customer_name;
      statusLabel = "deducted";
      countDeducted++;
    } else if (roll < 0.85) {
      nameOrStatus = "REJET";
      statusLabel = "rejected";
      countRejected++;
    } else if (roll < 0.93) {
      nameOrStatus = "OPPOSITION";
      statusLabel = "opposition";
      countOpposition++;
    } else {
      nameOrStatus = "COMPTE CLOTURE";
      statusLabel = "account_closed";
      countAccountClosed++;
    }

    // يوم الاقتطاع: استعمل jour_prel إن كان صالحًا، وإلا يوم عشوائي
    const day =
      inst.jour_prel === 10 || inst.jour_prel === 30
        ? inst.jour_prel
        : randomInt(1, 28);

    const line = buildRetourLine({
      ccp: inst.ccp,
      nameOrStatus,
      amount: inst.amount,
      day,
      month: inst.due_month,
      year: inst.due_year,
      storeCcp,
      reference: inst.reference,
    });

    lines.push(line);
  }

  // --------------------------------------------------------
  // أضف سطورًا غير مطابقة (لاختبار عدّاد unmatched)
  // --------------------------------------------------------
  // 1) سطور بـ CCP وهمي غير موجود في DB
  for (let i = 0; i < 3; i++) {
    const fakeCcp = String(randomInt(100000000, 9999999999));
    lines.push(
      buildRetourLine({
        ccp: fakeCcp,
        nameOrStatus: "زبون وهمي",
        amount: 5000,
        day: 15,
        month: randomInt(1, 12),
        year: 2026,
        storeCcp,
        reference: "FP9999999",
      })
    );
  }

  // 2) سطور بـ CCP صحيح لكن مبلغ خاطئ (لن تطابق)
  const sampleInst = toProcess[0];
  if (sampleInst) {
    for (let i = 0; i < 2; i++) {
      lines.push(
        buildRetourLine({
          ccp: sampleInst.ccp,
          nameOrStatus: sampleInst.customer_name,
          amount: 999999, // مبلغ خاطئ
          day: 15,
          month: sampleInst.due_month,
          year: sampleInst.due_year,
          storeCcp,
          reference: sampleInst.reference,
        })
      );
    }
  }

  // 3) سطور بـ CCP+مبلغ صحيحين لكن شهر خاطئ
  if (sampleInst) {
    const wrongMonth = sampleInst.due_month === 12 ? 1 : sampleInst.due_month + 1;
    for (let i = 0; i < 2; i++) {
      lines.push(
        buildRetourLine({
          ccp: sampleInst.ccp,
          nameOrStatus: sampleInst.customer_name,
          amount: sampleInst.amount,
          day: 15,
          month: wrongMonth,
          year: sampleInst.due_year,
          storeCcp,
          reference: sampleInst.reference,
        })
      );
    }
  }

  const unmatchedCount = 3 + 2 + 2;

  // --------------------------------------------------------
  // اكتب الملف
  // --------------------------------------------------------
  const absRetourPath = resolve(RETOUR_PATH);
  const dir = dirname(absRetourPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // اكتب بـ \n فقط (الـ parser يقسم على \n ويقصّ \r ضمنيًا عبر trim)
  writeFileSync(absRetourPath, lines.join("\n") + "\n", "utf-8");

  // --------------------------------------------------------
  // ملخص
  // --------------------------------------------------------
  console.log("[seed-retour] === الملخص ===");
  console.log(`  الملف:              ${absRetourPath}`);
  console.log(`  إجمالي السطور:      ${lines.length}`);
  console.log("");
  console.log("  مطابقة متوقعة:");
  console.log(`    - deducted:       ${countDeducted}`);
  console.log(`    - rejected:       ${countRejected}`);
  console.log(`    - opposition:     ${countOpposition}`);
  console.log(`    - account_closed: ${countAccountClosed}`);
  console.log(`    مجموع المطابقة:   ${countDeducted + countRejected + countOpposition + countAccountClosed}`);
  console.log("");
  console.log(`  غير مطابقة:          ${unmatchedCount}`);
  console.log(`    - CCP وهمي:       3`);
  console.log(`    - مبلغ خاطئ:      2`);
  console.log(`    - شهر خاطئ:       2`);
  console.log("");
  console.log("[seed-retour] === عيّنة من السطور الأولى ===");
  for (let i = 0; i < Math.min(5, lines.length); i++) {
    console.log(`  [${i + 1}] ${lines[i]}`);
    console.log(
      `       CCP="${lines[i].substring(0, 10)}" name="${lines[i].substring(10, 37).trim()}" amount="${lines[i].substring(37, 51).trim()}" date="${lines[i].substring(51, 61)}" storeCcp="${lines[i].substring(61, 71)}" ref="${lines[i].substring(71, 82).trim()}"`
    );
  }
  console.log("");
  console.log("[seed-retour] ✓ تم توليد ملف RETOUR.");
  console.log("");
  console.log("[seed-retour] === خطوات الاستخدام ===");
  console.log("  1. شغّل التطبيق: npm run dev");
  console.log("  2. سجّل الدخول: admin / admin1234");
  console.log("  3. اذهب إلى: الأقساط → استيراد RETOUR");
  console.log(`  4. اختر الملف: ${absRetourPath}`);
  console.log("  5. راجع التقرير: matched / unmatched / errors");
  console.log("");
  console.log("[seed-retour] === النتيجة المتوقعة بعد الاستيراد ===");
  console.log(`  matched = ${countDeducted + countRejected + countOpposition + countAccountClosed}`);
  console.log(`    deducted = ${countDeducted}`);
  console.log(`    rejected = ${countRejected}`);
  console.log(`    opposition = ${countOpposition}`);
  console.log(`    account_closed = ${countAccountClosed}`);
  console.log(`  unmatched = ${unmatchedCount}`);
  console.log(`  parseErrors = 0`);

  sqlite.close();
}

// ============================================================
// تشغيل
// ============================================================

main().catch((err: unknown) => {
  console.error("[seed-retour] ✗ خطأ أثناء التنفيذ:");
  console.error(err);
  process.exit(1);
});