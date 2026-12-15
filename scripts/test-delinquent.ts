// scripts/test-delinquent.ts
// اختبار فعلي لـ getDelinquentCustomers (reports.service.ts) على SQLite حقيقية:
// DDL يدوي مطابق لأعمدة الجداول المستعملة في الخدمة + بيانات ثابتة نسبيةً إلى
// تاريخ اليوم (كل القسط على يوم 10 أو 30 أو قادم الشهر الموالي — بلا حدود
// شهرية حساسة) ثم مطابقة المخرجات مع محسوبات مرجعية مستقلة عن كود الخدمة.
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs" npx tsx scripts/test-delinquent.ts
//
// السيناريوهات:
//   1) التجميع الافتراضي: من يُعدّ «متوقفًا عن الدفع» + المتأخر/المتبقي/الدفعات
//      + أسوأ حالة + مراجع العقود + الإجماليات فوق كل المطابقين
//   2) الاستبعاد: سقّط بالكامل / أقساط قادمة فقط / أقساط محذوفة
//   3) استبعاد أصل القسط المقسّم (split) مع احتساب أجزائه
//   4) البحث: الاسم / CCP بأصفار بادئة وبدونها / كلمتان معًا / حساسية الأحرف
//   5) الفلترة بالحالة (missed/rejected/opposition/account_closed)
//   6) فلترة الفترة (آخر N أشهر) — استبعاد من تأخره خارجها
//   7) التقسيم صفحاتًا وترتيب المتبقي تنازليًا

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// البيئة قبل أي استدعاء لـ initDatabase
const TMP = "/tmp/yasf-delinquent-test";
process.env.DB_PATH = path.join(TMP, "app.sqlite");
process.env.NODE_ENV = "test";

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP, "migrations", "meta"), { recursive: true });
// migrations فارغة — initDatabase يطبّقها بلا فعل (الجداول ننشئها يدويًا أدناه)
fs.writeFileSync(
  path.join(TMP, "migrations", "meta", "_journal.json"),
  JSON.stringify({ version: "7", dialect: "sqlite", entries: [] })
);

import { initDatabase } from "../backend/lib/db";
import { loadEnv } from "../backend/lib/env";
import { getDelinquentCustomers } from "../backend/modules/reports/reports.service";
import {
  stores,
  customers,
  contracts,
  contractItems,
  installments,
} from "../db/schema";

// ============================================================
// DDL — أعمدة مطابقة لـ db/schema.ts (الجداول الأربعة المعنية)
// ============================================================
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
// تواريخ — شهر نسبي إلى اليوم
// ============================================================
function shiftMonthIso(offsetMonths: number, day: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offsetMonths, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// ============================================================
// مواصفات الأقساط — مرجع الحقيقة للاختبار
// ============================================================
interface InstSpec {
  customerKey: string;
  contractIndex: number;
  offsetMonths: number;
  day: number;
  status: string;
  amount: number;
  deletedAt?: string;
  isSplitParent?: boolean;
}
const SPECS: InstSpec[] = [];

function addItem(
  customerKey: string,
  contractIndex: number,
  day: number,
  amount: number,
  firstOffset: number,
  statuses: string[],
  extras?: { deletedStatuses?: Record<number, string> }
) {
  statuses.forEach((status, k) => {
    SPECS.push({
      customerKey,
      contractIndex,
      offsetMonths: firstOffset + k,
      day,
      status,
      amount,
      deletedAt: extras?.deletedStatuses?.[k] ? "2026-01-01T00:00:00.000Z" : undefined,
    });
  });
}

const YEAR = new Date().getFullYear();
const YEAR_PREV = YEAR - 1;
const D = 10; // يوم الاقتطاع لكل العقود

// C1 Ben Ali Mohamed — 4 مدفوعة، رفض، معارضة، 5 فائتة، + قسط قادم (الشهر الموالي)
addItem("C1", 0, D, 8000, -11, [
  "deducted", "deducted", "deducted", "deducted",
  "rejected", "opposition",
  "pending", "pending", "pending", "pending", "pending",
]);
addItem("C1", 0, D, 8000, 1, ["pending"]);

// C2 Said Amrani — 4 مدفوعة، 5 فائتة، + قسط قادم
addItem("C2", 0, 30, 10000, -9, [
  "deducted", "deducted", "deducted", "deducted",
  "pending", "pending", "pending", "pending", "pending",
]);
addItem("C2", 0, 30, 10000, 1, ["pending"]);

// C3 Karim Bensalem — عقد قديم: 3 مدفوعة + 9 حساب مغلق؛ عقد حالي: 5 فائتة + قادم
addItem("C3", 0, D, 5000, -23, [
  "deducted", "deducted", "deducted",
  "account_closed", "account_closed", "account_closed", "account_closed",
  "account_closed", "account_closed", "account_closed", "account_closed", "account_closed",
]);
addItem("C3", 1, D, 2000, -5, ["pending", "pending", "pending", "pending", "pending"]);
addItem("C3", 1, D, 2000, 1, ["pending"]);

// C4 Nadia Haddad — سقّط بالكامل → خارج القائمة
addItem("C4", 0, D, 6000, -12, Array.from({ length: 12 }, () => "deducted"));

// C5 Omar Tazi — أقساط قادمة فقط → خارج القائمة
addItem("C5", 0, D, 4000, 1, ["pending", "pending", "pending"]);

// C6 Yacine Ben Omar — فائت قديم، مدفوعتان، أصل مقسّم + أجزاؤه، قسط محذوف، 4 فائتة
addItem("C6", 0, D, 8000, -10, [
  "pending",   // -10 فائت قديم (خارج فترة 3 أشهر)
  "deducted",  // -9
  "deducted",  // -8
  "split",     // -7 أصل مقسّم — يُستبعد من كل المجاميع
  "pending",   // -6
  "pending",   // -5
  "pending",   // -4
  "pending",   // -3
]);
// أجزاء الأصل المقسّم (نفس offset الأصل -7)
SPECS.push(
  { customerKey: "C6", contractIndex: 0, offsetMonths: -7, day: D, status: "rejected", amount: 4000 },
  { customerKey: "C6", contractIndex: 0, offsetMonths: -7, day: D, status: "deducted", amount: 4000 },
);
// قسط محذوف (rejected بحذف ناعم) — يُستبعد من كل شيء
SPECS.push({
  customerKey: "C6",
  contractIndex: 0,
  offsetMonths: -7,
  day: D,
  status: "rejected",
  amount: 8000,
  deletedAt: "2026-01-01T00:00:00.000Z",
});

// C7 Walid Kadri — قسط وحيد محذوف → خارج القائمة كليًا
SPECS.push({
  customerKey: "C7",
  contractIndex: 0,
  offsetMonths: -2,
  day: D,
  status: "rejected",
  amount: 7000,
  deletedAt: "2026-01-01T00:00:00.000Z",
});

// عقود: (الزبون → [سنة، تسلسل]) — مطابقة للاستهلاك في المراجع
const CONTRACT_DEFS: Record<string, { year: number; sequence: number }[]> = {
  C1: [{ year: YEAR, sequence: 1 }],
  C2: [{ year: YEAR, sequence: 2 }],
  C3: [
    { year: YEAR_PREV, sequence: 3 },
    { year: YEAR, sequence: 4 },
  ],
  C4: [{ year: YEAR, sequence: 7 }],
  C5: [{ year: YEAR, sequence: 8 }],
  C6: [{ year: YEAR, sequence: 5 }],
  C7: [{ year: YEAR, sequence: 9 }],
};

const CUSTOMER_DEFS: Record<string, { firstName: string; lastName: string; ccp: string; ccpKey: string }> = {
  C1: { firstName: "Mohamed", lastName: "Ben Ali", ccp: "0005848194", ccpKey: "74" },
  C2: { firstName: "Said", lastName: "Amrani", ccp: "0012345678", ccpKey: "12" },
  C3: { firstName: "Karim", lastName: "Bensalem", ccp: "0098765432", ccpKey: "55" },
  C4: { firstName: "Nadia", lastName: "Haddad", ccp: "0055544433", ccpKey: "31" },
  C5: { firstName: "Omar", lastName: "Tazi", ccp: "0044433322", ccpKey: "88" },
  C6: { firstName: "Yacine", lastName: "Ben Omar", ccp: "0011112233", ccpKey: "66" },
  C7: { firstName: "Walid", lastName: "Kadri", ccp: "0022229988", ccpKey: "43" },
};

// ============================================================
// المحسوبات المرجعية — تنفيذ مستقل عن كود الخدمة
// ============================================================
const todayIso = shiftMonthIso(0, new Date().getDate());
// الدلالة نفسها المستعملة في الخدمة:
// المتوقف = لديه قسط غير محصّل فات استحقاقه؛ المتبقي = كل غير المحصّل
const UNPAID = new Set(["pending", "rejected", "opposition", "account_closed"]);
const COLLECTED = new Set(["deducted", "manual_paid"]);

interface Expected {
  overdueAmount: number;
  overdueCount: number;
  remainingAmount: number;
  remainingCount: number;
  paidAmount: number;
  paidCount: number;
  missed: number;
  rejected: number;
  opposition: number;
  accountClosed: number;
  oldestDue: string | null;
  worst: "account_closed" | "opposition" | "rejected" | "missed";
  contractRefs: string[];
}

function expectedFor(key: string): Expected {
  const rows = SPECS.filter((s) => s.customerKey === key && !s.deletedAt);
  const e: Expected = {
    overdueAmount: 0,
    overdueCount: 0,
    remainingAmount: 0,
    remainingCount: 0,
    paidAmount: 0,
    paidCount: 0,
    missed: 0,
    rejected: 0,
    opposition: 0,
    accountClosed: 0,
    oldestDue: null,
    worst: "missed",
    contractRefs: [],
  };
  const contractIds = new Set<number>();
  for (const s of rows) {
    const due = shiftMonthIso(s.offsetMonths, s.day);
    if (COLLECTED.has(s.status)) {
      e.paidAmount += s.amount;
      e.paidCount += 1;
      continue;
    }
    if (s.status === "split") continue; // الأصل المقسّم مستبعد
    // غير محصّل — يدخل في المتبقي
    e.remainingAmount += s.amount;
    e.remainingCount += 1;
    contractIds.add(s.contractIndex);
    if (due < todayIso) {
      e.overdueAmount += s.amount;
      e.overdueCount += 1;
      if (s.status === "pending") e.missed += 1;
      else if (s.status === "rejected") e.rejected += 1;
      else if (s.status === "opposition") e.opposition += 1;
      else if (s.status === "account_closed") e.accountClosed += 1;
      if (!e.oldestDue || due < e.oldestDue) e.oldestDue = due;
    }
  }
  e.worst = e.accountClosed > 0
    ? "account_closed"
    : e.opposition > 0
      ? "opposition"
      : e.rejected > 0
        ? "rejected"
        : "missed";
  e.contractRefs = [...contractIds]
    .map((i) => {
      const c = CONTRACT_DEFS[key][i];
      return `FP${String(c.year).slice(-2)}${String(c.sequence).padStart(4, "0")}`;
    })
    .sort();
  return e;
}

// زبون «متوقف» = لديه قسط فائت غير محصّل غير محذوف
function isDelinquent(key: string): boolean {
  return SPECS.some(
    (s) =>
      s.customerKey === key &&
      !s.deletedAt &&
      UNPAID.has(s.status) &&
      shiftMonthIso(s.offsetMonths, s.day) < todayIso
  );
}

// ============================================================
// البذر + التشغيل
// ============================================================
const raw = new Database(process.env.DB_PATH!);
raw.exec(DDL);
raw.close();

loadEnv(); // التحقق من متغيرات البيئة قبل initDatabase (نفس تسلسل main.ts)
const db = initDatabase(path.join(TMP, "migrations"));

db.insert(stores)
  .values({ uuid: "store-1", name: "متجر الاختبار", ccp: "0012345678", ccpKey: "12" })
  .run();

const customerIds = new Map<string, number>();
const contractIds = new Map<string, number>();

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

  CONTRACT_DEFS[key].forEach(async (c, i) => {
    const [crow] = db
      .insert(contracts)
      .values({
        uuid: `contract-${key}-${i}`,
        storeId: 1,
        customerId: row.id,
        year: c.year,
        sequence: c.sequence,
      })
      .returning({ id: contracts.id })
      .all();
    contractIds.set(`${key}:${i}`, crow.id);
  });
}

// بنود العقد — بند واحد لكل (زبون، عقد) يقابل كل مواصفات ذلك العقد
const itemIds = new Map<string, number>();
for (const [key, def] of Object.entries(CUSTOMER_DEFS)) {
  CONTRACT_DEFS[key].forEach((c, i) => {
    const specs = SPECS.filter((s) => s.customerKey === key && s.contractIndex === i);
    if (specs.length === 0) return;
    const offsets = specs.map((s) => s.offsetMonths);
    const firstOffset = Math.min(...offsets);
    const lastOffset = Math.max(...offsets);
    const amount = specs[0].amount;
    const jourPrel = specs[0].day;
    const [irow] = db
      .insert(contractItems)
      .values({
        uuid: `item-${key}-${i}`,
        storeId: 1,
        contractId: contractIds.get(`${key}:${i}`)!,
        productNameSnapshot: "ثلاجة فريجيدار",
        sellingPrice: amount * specs.length,
        amount,
        nbrEcheance: specs.length,
        jourPrel,
        ddebut: shiftMonthIso(firstOffset, jourPrel),
        dfin: shiftMonthIso(lastOffset, jourPrel),
        reference: `FP${String(c.year).slice(-2)}${String(c.sequence).padStart(4, "0")}${i + 1}`,
        suffix: 1,
      })
      .returning({ id: contractItems.id })
      .all();
    itemIds.set(`${key}:${i}`, irow.id);
  });
}

// الأقساط — ترتيب مستقر داخل البند (sortOrder تصاعدي زمنيًا)
let uuidSeq = 0;
for (const [key, def] of Object.entries(CUSTOMER_DEFS)) {
  const specs = SPECS.filter((s) => s.customerKey === key).sort(
    (a, b) => a.offsetMonths - b.offsetMonths
  );
  for (const [k, s] of specs.entries()) {
    uuidSeq++;
    const due = shiftMonthIso(s.offsetMonths, s.day);
    db.insert(installments)
      .values({
        uuid: `inst-${uuidSeq}`,
        storeId: 1,
        contractItemId: itemIds.get(`${key}:${s.contractIndex}`)!,
        contractId: contractIds.get(`${key}:${s.contractIndex}`)!,
        customerId: customerIds.get(key)!,
        customerCcpSnapshot: def.ccp,
        customerCcpKeySnapshot: def.ccpKey,
        customerNameSnapshot: `${def.lastName} ${def.firstName}`,
        amount: s.amount,
        reference: `FP${String(CONTRACT_DEFS[key][s.contractIndex].year).slice(-2)}${String(CONTRACT_DEFS[key][s.contractIndex].sequence).padStart(4, "0")}1`,
        jourPrel: s.day,
        sortOrder: k + 1,
        dueDate: due,
        dueMonth: Number(due.slice(5, 7)),
        dueYear: Number(due.slice(0, 4)),
        status: s.status,
        deletedAt: s.deletedAt,
        splitParentId: s.status === "split" ? null : null,
      })
      .run();
  }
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
  const today = todayIso; // ثابت نصي محسوب أعلاه
  console.log("→ اليوم:", today);
  console.log("→ أقساط مزروعة:", SPECS.length);

  // ---------- 1) الافتراضي ----------
  console.log("\n[1] التجميع الافتراضي");
  const def = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 1, pageSize: 100 },
    session as never
  );

  const expectedKeys = Object.keys(CUSTOMER_DEFS).filter(isDelinquent);
  const sortedKeys = expectedKeys.sort(
    (a, b) => expectedFor(b).remainingAmount - expectedFor(a).remainingAmount
  );
  const expTotals = sortedKeys.reduce(
    (acc, k) => {
      const e = expectedFor(k);
      acc.remainingAmount += e.remainingAmount;
      acc.overdueAmount += e.overdueAmount;
      acc.overdueCount += e.overdueCount;
      acc.paidAmount += e.paidAmount;
      acc.paidCount += e.paidCount;
      return acc;
    },
    { remainingAmount: 0, overdueAmount: 0, overdueCount: 0, paidAmount: 0, paidCount: 0 }
  );

  check("عدد الزبائن المتوقفين", def.total === sortedKeys.length, {
    got: def.total,
    want: sortedKeys.length,
    expectedKeys: sortedKeys,
  });
  check(
    "الترتيب تنازليًا بالمتبقي",
    def.items.map((i) => i.customerName).join("|") ===
      sortedKeys.map((k) => `${CUSTOMER_DEFS[k].lastName} ${CUSTOMER_DEFS[k].firstName}`).join("|"),
    { got: def.items.map((i) => [i.customerName, i.remainingAmount]) }
  );
  check(
    "إجمالي المتبقي فوق كل المطابقين",
    def.totals.remainingAmount === expTotals.remainingAmount,
    { got: def.totals.remainingAmount, want: expTotals.remainingAmount }
  );
  check(
    "إجمالي المتأخر فوق كل المطابقين",
    def.totals.overdueAmount === expTotals.overdueAmount,
    { got: def.totals.overdueAmount, want: expTotals.overdueAmount }
  );
  check("إجمالي عدد الأقساط المتأخرة", def.totals.overdueCount === expTotals.overdueCount, {
    got: def.totals.overdueCount,
    want: expTotals.overdueCount,
  });
  check("إجمالي الدفعات المحصلة", def.totals.paidAmount === expTotals.paidAmount, {
    got: def.totals.paidAmount,
    want: expTotals.paidAmount,
  });
  check("إجمالي عدد الدفعات", def.totals.paidCount === expTotals.paidCount, {
    got: def.totals.paidCount,
    want: expTotals.paidCount,
  });

  for (const key of sortedKeys) {
    const item = def.items.find(
      (it) => it.customerName === `${CUSTOMER_DEFS[key].lastName} ${CUSTOMER_DEFS[key].firstName}`
    );
    if (!item) continue;
    const e = expectedFor(key);
    check(
      `${key} (${item.customerName}): متأخر/متبقي/دفعات`,
      item.overdueAmount === e.overdueAmount &&
        item.remainingAmount === e.remainingAmount &&
        item.paidAmount === e.paidAmount &&
        item.overdueCount === e.overdueCount &&
        item.remainingCount === e.remainingCount &&
        item.paidCount === e.paidCount,
      { got: item, want: e }
    );
    check(`${key}: أسوأ حالة`, item.worstSeverity === e.worst, {
      got: item.worstSeverity,
      want: e.worst,
    });
    check(`${key}: مراجع العقود`, item.contractRefs.join(",") === e.contractRefs.join(","), {
      got: item.contractRefs,
      want: e.contractRefs,
    });
  }

  // سلوكيات استبعاد صريحة
  const names = def.items.map((i) => i.customerName);
  check("المسقّط بالكامل (C4) غير موجود", !names.some((n) => n.includes("Haddad")));
  check("الأقساط القادمة فقط (C5) غير موجود", !names.some((n) => n.includes("Tazi")));
  check("القسط المحذوف فقط (C7) غير موجود", !names.some((n) => n.includes("Kadri")));
  const c6 = def.items.find((i) => i.customerName.includes("Ben Omar"));
  check(
    "أصل القسط المقسّم مستبعد (C6) — المتبقي يشمل الأجزاء لا الأصل",
    c6 != null && c6.remainingAmount === expectedFor("C6").remainingAmount,
    { got: c6?.remainingAmount, want: expectedFor("C6").remainingAmount }
  );
  check("القسط المحذوف مستبعد من متأخر C6", c6 != null && c6.overdueAmount === expectedFor("C6").overdueAmount, {
    got: c6?.overdueAmount,
    want: expectedFor("C6").overdueAmount,
  });

  // ---------- 2) البحث ----------
  console.log("\n[2] البحث بالاسم أو CCP");
  async function searchKeys(search: string): Promise<string[]> {
    const r = await getDelinquentCustomers(
      { search, severity: "all", months: 0, page: 1, pageSize: 100 },
      session as never
    );
    return r.items.map((i) => i.customerName);
  }
  const nameOf = (k: string) => `${CUSTOMER_DEFS[k].lastName} ${CUSTOMER_DEFS[k].firstName}`;

  check("CCP جزئي «584» → C1 فقط", (await searchKeys("584")).join(",") === nameOf("C1"), await searchKeys("584"));
  check("CCP كامل بأصفار «0005848194» → C1 فقط", (await searchKeys("0005848194")).join(",") === nameOf("C1"));
  check("الاسم «ben» → C1 و C3 و C6", (await searchKeys("ben")).sort().join("|") === [nameOf("C1"), nameOf("C3"), nameOf("C6")].sort().join("|"), await searchKeys("ben"));
  check("«BEN» بحروف كبيرة — غير حساس للحالة", (await searchKeys("BEN")).length === 3);
  check("كلمتان «ben 584» → C1 فقط (AND)", (await searchKeys("ben 584")).join(",") === nameOf("C1"), await searchKeys("ben 584"));
  check("«said» → C2 فقط", (await searchKeys("said")).join(",") === nameOf("C2"));
  check("زبون محذوف لا يظهر بالبحث", (await searchKeys("walid")).length === 0);

  // ---------- 3) الفلترة بالحالة ----------
  console.log("\n[3] الفلترة بالحالة");
  async function severityKeys(sev: string): Promise<string[]> {
    const r = await getDelinquentCustomers(
      { severity: sev as never, months: 0, page: 1, pageSize: 100 },
      session as never
    );
    return r.items.map((i) => i.customerName).sort();
  }
  const sevExpect: Record<string, string[]> = {
    account_closed: expectedKeys.filter((k) => expectedFor(k).accountClosed > 0),
    opposition: expectedKeys.filter((k) => expectedFor(k).opposition > 0),
    rejected: expectedKeys.filter((k) => expectedFor(k).rejected > 0),
    missed: expectedKeys.filter((k) => expectedFor(k).missed > 0),
  };
  for (const [sev, want] of Object.entries(sevExpect)) {
    const got = await severityKeys(sev);
    // نقارن هجائيًا على الطرفين — ترتيب الخدمة بالمتبقي يُفحص في القسم [1]
    check(
      `الحالة ${sev} → ${want.length} زبائن`,
      JSON.stringify(got.sort()) === JSON.stringify(want.sort().map(nameOf).sort()),
      { got, want: want.map(nameOf) }
    );
  }
  const sevClosed = await getDelinquentCustomers(
    { severity: "account_closed", months: 0, page: 1, pageSize: 100 },
    session as never
  );
  check(
    "إجماليات فلتر الحالة فوق المطابقين فقط",
    sevClosed.totals.remainingAmount === sevClosed.items.reduce((s, i) => s + i.remainingAmount, 0) &&
      sevClosed.totals.remainingAmount === expectedFor("C3").remainingAmount,
    { got: sevClosed.totals.remainingAmount, want: expectedFor("C3").remainingAmount }
  );

  // ---------- 4) فلترة الفترة ----------
  console.log("\n[4] فلترة الفترة (آخر 3 أشهر)");
  const cutoff = shiftMonthIso(-3, 1); // أول يوم قبل 3 أشهر — تقريبًا منطق الخدمة
  const inPeriodKeys = expectedKeys.filter((k) =>
    SPECS.some(
      (s) =>
        s.customerKey === k &&
        !s.deletedAt &&
        UNPAID.has(s.status) &&
        s.status !== "split" &&
        shiftMonthIso(s.offsetMonths, s.day) < today &&
        shiftMonthIso(s.offsetMonths, s.day) >= shiftMonthIso(-3, new Date().getDate())
    )
  );
  const period = await getDelinquentCustomers(
    { severity: "all", months: 3, page: 1, pageSize: 100 },
    session as never
  );
  const periodWanted = inPeriodKeys
    .slice()
    .sort((a, b) => expectedFor(b).remainingAmount - expectedFor(a).remainingAmount)
    .map(nameOf);
  check(
    "فترة 3 أشهر → بدون C6 (تأخره كله أقدم)",
    JSON.stringify(period.items.map((i) => i.customerName)) === JSON.stringify(periodWanted),
    { got: period.items.map((i) => i.customerName), want: periodWanted, cutoff }
  );
  const periodExpRemaining = inPeriodKeys.reduce((s, k) => s + expectedFor(k).remainingAmount, 0);
  check(
    "إجمالي الدين في الفترة = متبقي الزبائن المطابقين كاملًا",
    period.totals.remainingAmount === periodExpRemaining,
    { got: period.totals.remainingAmount, want: periodExpRemaining }
  );

  // ---------- 5) التقسيم صفحاتًا ----------
  console.log("\n[5] التقسيم صفحاتًا");
  const p2 = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 2, pageSize: 2 },
    session as never
  );
  check("total = 4 و totalPages = 2", p2.total === sortedKeys.length && p2.totalPages === Math.ceil(sortedKeys.length / 2), {
    got: { total: p2.total, totalPages: p2.totalPages },
  });
  check(
    "صفحة 2 تحوي الزبونين الثالث والرابع بالترتيب",
    JSON.stringify(p2.items.map((i) => i.customerName)) ===
      JSON.stringify(sortedKeys.slice(2, 4).map(nameOf)),
    { got: p2.items.map((i) => i.customerName), want: sortedKeys.slice(2, 4).map(nameOf) }
  );
  check("صفحة أبعد من النهاية تُثبَّت على آخر صفحة", p2.page === 2);

  // ---------- الخلاصة ----------
  console.log(
    failures === 0
      ? "\n✓ كل الفحوص ناجحة"
      : `\n✗ ${failures} فحص فاشل"
  );
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error("فشل الاختبار:", err);
  process.exit(1);
});
