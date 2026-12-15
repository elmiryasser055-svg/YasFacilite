// scripts/test-reports-consistency.ts
// اختبار فعلي لاتساق تعريفات التقارير بين تبويبات ReportsPage على SQLite
// حقيقية — يتحقق من الإصلاحات الثلاثة لتعارض البيانات:
//   1) «المتأخر» في بطاقات المتأخرات = الحالات الأربع غير المحصّلة الفائتة
//      (مطابق لجدول «المتأخرات حسب الزبون» وتبويب «المتوقفون عن الدفع»)
//      — كان pending فقط فكان الرقمان مختلفان في نفس التبويب.
//   2) البطاقات الثلاث (متأخر / مستحق هذا الشهر / قادم) متفريقلة: كل قسط
//      غير محصّل يظهر في بطاقة واحدة فقط — كان فيه تراكب واحتساب مزدوج.
//   3) الأقساط المحذوفة (deletedAt) مستبعدة من: الملخص الشهري، اتجاه
//      السنة، المتأخرات، زبائن الخطر — اتساقًا مع بقية التقارير.
// والمتوقع من كل فحص يُحسب هنا مستقلًا من مواصفات البذر (المرجع).
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 \
//   npx tsx scripts/test-reports-consistency.ts

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// البيئة قبل أي استدعاء لـ initDatabase
const TMP = "/tmp/yasf-reports-consistency-test";
process.env.DB_PATH = path.join(TMP, "app.sqlite");
process.env.NODE_ENV = "test";

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP, "migrations", "meta"), { recursive: true });
fs.writeFileSync(
  path.join(TMP, "migrations", "meta", "_journal.json"),
  JSON.stringify({ version: "7", dialect: "sqlite", entries: [] })
);

import { initDatabase } from "../backend/lib/db";
import { loadEnv } from "../backend/lib/env";
import {
  getOutstandingReport,
  getMonthlySummary,
  getYearTrend,
  getRiskCustomers,
  getDelinquentCustomers,
} from "../backend/modules/reports/reports.service";
import { getReceivablesByCustomer } from "../backend/modules/reports/collection.service";
import {
  stores,
  customers,
  contracts,
  contractItems,
  installments,
} from "../db/schema";

// DDL — نفس الجداول في test-delinquent.ts (الجداول الخمسة المعنية)
const DDL = `
CREATE TABLE stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  name TEXT NOT NULL,
  ccp TEXT NOT NULL,
  ccp_key TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  ccp TEXT NOT NULL,
  ccp_key TEXT NOT NULL,
  ccp_normalized TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  device_id INTEGER
);
CREATE TABLE contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  sequence INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  device_id INTEGER
);
CREATE TABLE contract_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  product_id INTEGER,
  category_id INTEGER,
  product_name_snapshot TEXT NOT NULL,
  product_cost_price_snapshot REAL,
  selling_price REAL NOT NULL,
  amount REAL NOT NULL,
  nbr_echeance INTEGER NOT NULL,
  jour_prel INTEGER NOT NULL,
  ddebut TEXT NOT NULL,
  dfin TEXT NOT NULL,
  reference TEXT NOT NULL,
  suffix INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  device_id INTEGER
);
CREATE TABLE installments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL,
  contract_item_id INTEGER NOT NULL REFERENCES contract_items(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  customer_ccp_snapshot TEXT NOT NULL,
  customer_ccp_key_snapshot TEXT NOT NULL,
  customer_name_snapshot TEXT NOT NULL,
  amount REAL NOT NULL,
  reference TEXT NOT NULL,
  jour_prel INTEGER NOT NULL,
  sort_order INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  due_month INTEGER NOT NULL,
  due_year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  poste_reference TEXT,
  processed_at TEXT,
  processed_date TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  device_id INTEGER,
  split_parent_id INTEGER,
  split_index INTEGER,
  split_total INTEGER
);
`;

// ============================================================
// تواريخ — نفس منطق الخدمات (ISO محلي)
// ============================================================
function isoOf(d: Date): string {
  return [
    String(d.getFullYear()),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function shiftMonthIso(offsetMonths: number, day: number): string {
  const now = new Date();
  return isoOf(new Date(now.getFullYear(), now.getMonth() + offsetMonths, day));
}
const TODAY = isoOf(new Date());
const NOW = new Date();
const LAST_DAY_OF_MONTH = new Date(
  NOW.getFullYear(),
  NOW.getMonth() + 1,
  0
).getDate();

// ============================================================
// مواصفات الأقساط — مرجع الحقيقة
// ============================================================
interface InstSpec {
  customerKey: string;
  offsetMonths: number;
  day: number;
  status: string;
  amount: number;
  deletedAt?: boolean;
}
const SPECS: InstSpec[] = [
  // C1 — قلب اختبار اتساق «المتأخر» (الحالات الأربع الفائتة)
  { customerKey: "C1", offsetMonths: -2, day: 10, status: "pending", amount: 5000 },
  { customerKey: "C1", offsetMonths: -1, day: 10, status: "rejected", amount: 7000 },
  { customerKey: "C1", offsetMonths: -1, day: 25, status: "opposition", amount: 3000 },
  { customerKey: "C1", offsetMonths: -3, day: 5, status: "account_closed", amount: 2000 },
  // محذوف فائت 9999 + محذوف مرفوض 8888 — يجب استبعادهما من كل التبويبات
  { customerKey: "C1", offsetMonths: -1, day: 10, status: "pending", amount: 9999, deletedAt: true },
  { customerKey: "C1", offsetMonths: -2, day: 12, status: "rejected", amount: 8888, deletedAt: true },
  // أصل مقسّم 8000 — مستبعد دائمًا من التقارير
  { customerKey: "C1", offsetMonths: -1, day: 10, status: "split", amount: 8000 },
  // مستحق هذا الشهر: اليوم نفسه + آخر اليوم (بلا تراكب مع المتأخر)
  { customerKey: "C1", offsetMonths: 0, day: NOW.getDate(), status: "pending", amount: 1500 },
  { customerKey: "C1", offsetMonths: 0, day: LAST_DAY_OF_MONTH, status: "pending", amount: 2500 },
  // قادم: الشهر الموالي + بعده
  { customerKey: "C1", offsetMonths: 1, day: 10, status: "pending", amount: 4000 },
  { customerKey: "C1", offsetMonths: 2, day: 10, status: "pending", amount: 4000 },
  // C2 — مدفوعات وقادم فقط: ليس متوقفًا وليس في زبائن الخطر
  { customerKey: "C2", offsetMonths: -1, day: 10, status: "deducted", amount: 6000 },
  { customerKey: "C2", offsetMonths: -2, day: 15, status: "manual_paid", amount: 4500 },
  { customerKey: "C2", offsetMonths: 1, day: 10, status: "pending", amount: 3500 },
];

const CUSTOMER_DEFS = {
  C1: { firstName: "محمد", lastName: "بن علي", ccp: "0012345678", ccpKey: "12" },
  C2: { firstName: "أمين", lastName: "سعيدي", ccp: "0098765432", ccpKey: "34" },
};

const UNPAID = ["pending", "rejected", "opposition", "account_closed"];

function dueOf(s: InstSpec): string {
  return shiftMonthIso(s.offsetMonths, s.day);
}

// المتوقع — المتأخر الفائت غير المحصّل غير المحذوف (الحالات الأربع)
function expectedOverdue(): InstSpec[] {
  return SPECS.filter(
    (s) =>
      !s.deletedAt &&
      UNPAID.includes(s.status) &&
      dueOf(s) < TODAY
  );
}

// المتوقع — البطاقات الثلاث متفريقلة
function expectedBuckets() {
  const rows = SPECS.filter((s) => !s.deletedAt && UNPAID.includes(s.status));
  const overdue = rows.filter((s) => dueOf(s) < TODAY);
  const dueThisMonth = rows.filter(
    (s) =>
      s.status === "pending" &&
      dueOf(s) >= TODAY &&
      Number(dueOf(s).slice(5, 7)) === NOW.getMonth() + 1 &&
      Number(dueOf(s).slice(0, 4)) === NOW.getFullYear()
  );
  const upcoming = rows.filter(
    (s) =>
      s.status === "pending" &&
      dueOf(s) >= TODAY &&
      !(
        Number(dueOf(s).slice(5, 7)) === NOW.getMonth() + 1 &&
        Number(dueOf(s).slice(0, 4)) === NOW.getFullYear()
      )
  );
  const sum = (rs: InstSpec[]) => rs.reduce((a, s) => a + s.amount, 0);
  return { overdue, dueThisMonth, upcoming, sum };
}

// المتوقع — أعمار المتأخر (نفس صيغة الخدمة: أيام كاملة منذ الاستحقاق)
function expectedAging() {
  const todayMs = new Date(`${TODAY}T00:00:00`).getTime();
  const buckets = [
    { bucket: "1-30" as const, min: 1, max: 30 },
    { bucket: "31-60" as const, min: 31, max: 60 },
    { bucket: "61-90" as const, min: 61, max: 90 },
    { bucket: "90+" as const, min: 91, max: Number.POSITIVE_INFINITY },
  ];
  return buckets.map((b) => {
    const br = expectedOverdue().filter((s) => {
      const dueMs = new Date(`${dueOf(s)}T00:00:00`).getTime();
      const daysLate = Math.floor((todayMs - dueMs) / (24 * 60 * 60 * 1000));
      return daysLate >= b.min && daysLate <= b.max;
    });
    return {
      bucket: b.bucket,
      count: br.length,
      amount: br.reduce((a, s) => a + s.amount, 0),
    };
  });
}

// ============================================================
// البذر
// ============================================================
const raw = new Database(process.env.DB_PATH!);
raw.exec(DDL);
raw.close();

loadEnv();
const db = initDatabase(path.join(TMP, "migrations"));

db.insert(stores)
  .values({ uuid: "store-1", name: "متجر الاختبار", ccp: "0012345678", ccpKey: "12" })
  .run();

const customerIds = new Map<string, number>();
for (const [key, def] of Object.entries(CUSTOMER_DEFS)) {
  const [row] = db
    .insert(customers)
    .values({
      uuid: `cust-${key}`,
      storeId: 1,
      firstName: def.firstName,
      lastName: def.lastName,
      ccp: def.ccp,
      ccpKey: def.ccpKey,
      ccpNormalized: def.ccp.replace(/^0+/, ""),
    })
    .returning({ id: customers.id })
    .all();
  customerIds.set(key, row.id);

  const [crow] = db
    .insert(contracts)
    .values({
      uuid: `contract-${key}`,
      storeId: 1,
      customerId: row.id,
      year: 2025,
      sequence: key === "C1" ? 1 : 2,
    })
    .returning({ id: contracts.id })
    .all();

  const [irow] = db
    .insert(contractItems)
    .values({
      uuid: `item-${key}`,
      storeId: 1,
      contractId: crow.id,
      productNameSnapshot: "ثلاجة فريجيدار",
      sellingPrice: 60000,
      amount: 6000,
      nbrEcheance: 10,
      jourPrel: 10,
      ddebut: shiftMonthIso(-3, 10),
      dfin: shiftMonthIso(2, 10),
      reference: `FP25${key === "C1" ? "0001" : "0002"}1`,
      suffix: 1,
    })
    .returning({ id: contractItems.id })
    .all();

  SPECS.filter((s) => s.customerKey === key).forEach((s, k) => {
    const due = dueOf(s);
    db.insert(installments)
      .values({
        uuid: `inst-${key}-${k}`,
        storeId: 1,
        contractItemId: irow.id,
        contractId: crow.id,
        customerId: row.id,
        customerCcpSnapshot: def.ccp,
        customerCcpKeySnapshot: def.ccpKey,
        customerNameSnapshot: `${def.lastName} ${def.firstName}`,
        amount: s.amount,
        reference: `FP25${key === "C1" ? "0001" : "0002"}1`,
        jourPrel: 10,
        sortOrder: k + 1,
        dueDate: due,
        dueMonth: Number(due.slice(5, 7)),
        dueYear: Number(due.slice(0, 4)),
        status: s.status,
        deletedAt: s.deletedAt ? "2026-01-01T00:00:00.000Z" : undefined,
      })
      .run();
  });
}

const session = {
  token: "test",
  userId: 1,
  role: "owner" as const,
  permissions: [] as string[],
  storeId: 1,
  lastActivityAt: 0,
};

// ============================================================
// الاختبارات
// ============================================================
let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}`);
    if (detail !== undefined) console.log("    ", JSON.stringify(detail, null, 2));
  }
}

async function run() {
  console.log("→ اليوم:", TODAY);

  // ---------- 1) بطاقات المتأخرات الثلاث ----------
  console.log("\n[1] بطاقات المتأخرات: تعريف الحالات الأربع + تفريد البطاقات");
  const out = await getOutstandingReport(session as never);
  const eb = expectedBuckets();

  check(
    "المتأخر يشمل الحالات الأربع غير المحصّلة الفائتة (المبلغ)",
    out.overdueAmount === eb.sum(eb.overdue),
    { got: out.overdueAmount, want: eb.sum(eb.overdue) }
  );
  check(
    "المتأخر يشمل الحالات الأربع (العدد = 4)",
    out.overdueCount === eb.overdue.length,
    { got: out.overdueCount, want: eb.overdue.length }
  );
  check(
    "مستحق هذا الشهر بلا تراكب مع المتأخر (المبلغ)",
    out.dueThisMonthAmount === eb.sum(eb.dueThisMonth),
    { got: out.dueThisMonthAmount, want: eb.sum(eb.dueThisMonth) }
  );
  check(
    "قادم بلا تراكب مع مستحق هذا الشهر (المبلغ)",
    out.upcomingAmount === eb.sum(eb.upcoming),
    { got: out.upcomingAmount, want: eb.sum(eb.upcoming) }
  );
  check(
    "البطاقات الثلاث متفريقلة: مجموعها = كل غير المحصّل المزروع",
    out.overdueAmount + out.dueThisMonthAmount + out.upcomingAmount ===
      eb.sum(SPECS.filter((s) => !s.deletedAt && UNPAID.includes(s.status)))
  );

  // ---------- 2) أعمار المتأخرات فوق التعريف الموحّد ----------
  console.log("\n[2] أعمار المتأخرات");
  const ea = expectedAging();
  out.aging.forEach((b, i) => {
    check(
      `فئة ${b.bucket}: المبلغ`,
      b.amount === ea[i].amount && b.count === ea[i].count,
      { got: b, want: ea[i] }
    );
  });

  // ---------- 3) اتساق المتأخر بين التبويبات الثلاثة ----------
  console.log("\n[3] اتساق «المتأخر» بين المتأخرات / حسب الزبون / المتوقفون");
  const recv = await getReceivablesByCustomer(1, { page: 1, pageSize: 10 });
  const recvSum = recv.items.reduce((a, c) => a + c.totalAmount, 0);
  const del = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 1, pageSize: 100 },
    session as never
  );

  check(
    "بطاقة المتأخر = مجموع جدول «المتأخرات حسب الزبون»",
    out.overdueAmount === recvSum,
    { got: out.overdueAmount, want: recvSum }
  );
  check(
    "بطاقة المتأخر = إجمالي «المتأخر» في تبويب المتوقفين عن الدفع",
    out.overdueAmount === del.totals.overdueAmount,
    { got: out.overdueAmount, want: del.totals.overdueAmount }
  );
  check(
    "المتأخرات حسب الزبون: زبون واحد (C1) بعدد 4 أقساط",
    recv.total === 1 &&
      recv.items.length === 1 &&
      recv.items[0]?.totalCount === 4 &&
      recv.items[0]?.totalAmount === 17000,
    { got: recv.items.map((i) => [i.customerName, i.totalCount, i.totalAmount]) }
  );
  check(
    "أسوأ حالة C1 = حساب مغلق وعدد كل الحالات صحيح",
    recv.items[0]?.worstSeverity === "account_closed" &&
      recv.items[0]?.missedCount === 1 &&
      recv.items[0]?.rejectedCount === 1 &&
      recv.items[0]?.oppositionCount === 1 &&
      recv.items[0]?.accountClosedCount === 1,
    { got: recv.items[0] }
  );
  check(
    "أقدم استحقاق C1 = أقدم قسط متأخر غير محذوف",
    recv.items[0]?.oldestDueDate === shiftMonthIso(-3, 5),
    { got: recv.items[0]?.oldestDueDate, want: shiftMonthIso(-3, 5) }
  );

  // ---------- 4) استبعاد المحذوف والمقسّم من الملخص الشهري ----------
  console.log("\n[4] الملخص الشهري: استبعاد المحذوف والمقسّم");
  // شهر المواصفات -1 (صفوفه: مرفوض 7000، معارضة 3000، محذوف 9999، مقسّم 8000،
  // واقتطاع C2 الناجح 6000) — المتوقع: 16000 فقط
  const refDate = shiftMonthIso(-1, 10);
  const refMonth = Number(refDate.slice(5, 7));
  const refYear = Number(refDate.slice(0, 4));
  const monthly = await getMonthlySummary(refMonth, refYear, session as never);
  check(
    `الملخص الشهري لشهر البذر (${refMonth}/${refYear}) = 16000 بلا المحذوف 9999 ولا المقسّم 8000`,
    monthly.totalDue === 16000,
    { got: monthly.totalDue, want: 16000, statuses: monthly.statuses }
  );
  check(
    "المرفوض في ذلك الشهر = 7000 (المحذوف 8888 في شهر آخر والمقسّم مستبعد)",
    monthly.totalRejected === 7000,
    { got: monthly.totalRejected }
  );
  check(
    "المقتطع في ذلك الشهر = 6000 (دفعة C2 الناجحة)",
    monthly.totalDeducted === 6000,
    { got: monthly.totalDeducted }
  );

  // ---------- 5) اتجاه السنة: نفس الاستبعادات + اتساق مع الملخص ----------
  console.log("\n[5] اتجاه السنة");
  const trend = await getYearTrend(NOW.getFullYear(), session as never);
  const rowsThisYear = SPECS.filter(
    (s) =>
      !s.deletedAt &&
      s.status !== "split" &&
      Number(dueOf(s).slice(0, 4)) === NOW.getFullYear()
  );
  let trendOk = true;
  const trendDetail: unknown[] = [];
  for (let m = 1; m <= 12; m++) {
    const want = rowsThisYear
      .filter((s) => Number(dueOf(s).slice(5, 7)) === m)
      .reduce((a, s) => a + s.amount, 0);
    const got = trend.months[m - 1]?.totalDue ?? -1;
    if (got !== want) {
      trendOk = false;
      trendDetail.push({ month: m, got, want });
    }
  }
  check("اتجاه السنة: كل شهر = مجموع غير المحذوف وغير المقسّم فيه", trendOk, trendDetail);
  check(
    "إجمالي السنة = مجموع الأشهر الـ12 (اتساق مع الملخص الشهري)",
    trend.months.reduce((a, m) => a + m.totalDue, 0) ===
      rowsThisYear.reduce((a, s) => a + s.amount, 0)
  );

  // ---------- 6) زبائن الخطر: استبعاد المحذوف ----------
  console.log("\n[6] زبائن الخطر");
  const risk = await getRiskCustomers(12, 50, session as never);
  check(
    "زبون خطر واحد فقط (C1) — C2 بلا مشاكل",
    risk.items.length === 1 && risk.items[0]?.name === "بن علي محمد",
    { got: risk.items.map((i) => i.name) }
  );
  check(
    "عدّادات C1: مرفوض 1 (المحذوف مستبعد) / معارضة 1 / حساب مغلق 1",
    risk.items[0]?.rejectedCount === 1 &&
      risk.items[0]?.oppositionCount === 1 &&
      risk.items[0]?.accountClosedCount === 1,
    { got: risk.items[0] }
  );
  check(
    "إجمالي مبالغ مشاكل C1 = 12000 (بلا المحذوف)",
    risk.items[0]?.totalAmount === 12000,
    { got: risk.items[0]?.totalAmount, want: 12000 }
  );
  check(
    "آخر مشكلة C1 = أحدث تاريخ مشكلة (الاستحقاق)",
    risk.items[0]?.lastIssueDate === shiftMonthIso(-1, 25),
    { got: risk.items[0]?.lastIssueDate, want: shiftMonthIso(-1, 25) }
  );

  // ---------- 7) المتوقفون عن الدفع: C1 فقط والإجماليات متسقة ----------
  console.log("\n[7] المتوقفون عن الدفع");
  check(
    "زبون متوقف واحد (C2 ليس متوقفًا — لا فائت غير محصّل)",
    del.total === 1 && del.items.length === 1,
    { got: del.total }
  );
  check(
    "متأخر C1 في القائمة = 17000 (مطابق لبطاقة المتأخرات)",
    del.items[0]?.overdueAmount === 17000,
    { got: del.items[0]?.overdueAmount, want: 17000 }
  );
  check(
    "المتبقي C1 = متأخر 17000 + قادم غير مقتطع 12000 (1500+2500+4000+4000)",
    del.items[0]?.remainingAmount === 29000,
    { got: del.items[0]?.remainingAmount, want: 29000 }
  );
  check(
    "دفعات C1 = صفر (لا مقطوعًا ولا يدويًا) وC2 ليس في القائمة أصلًا",
    del.items[0]?.paidAmount === 0 && del.totals.paidAmount === 0,
    { got: del.totals }
  );

  console.log(
    failures === 0
      ? "\n✅ كل الفحوص ناجحة — تعريفات التقارير متسقة عبر التبويبات"
      : `\n❌ فشل ${failures} فحص/فحوص`
  );
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
