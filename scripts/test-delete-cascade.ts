// scripts/test-delete-cascade.ts
// اختبار فعلي لحذف العقد وحذف الزبون مع عقوده (contracts.service /
// customers.service) على SQLite حقيقية — DDL يدوي مطابق لأعمدة الجداول.
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs" BETTER_SQLITE3_DIR=/tmp/bsql3 npx tsx scripts/test-delete-cascade.ts
//
// السيناريوهات:
//   1) deleteContract: عقد كامل (عقد + بنوده + أقساطه) يُوسَم محذوفًا
//      ناعمًا (deletedAt) مع status=cancelled للعقد والبنود — والأقساط
//      بلا تغيير status (عمود status لا يحمل cancelled في enum الأقساط)
//   2) الإحصائيات المُرجَعة (itemsDeleted / installmentsDeleted) صحيحة
//   3) العقد الأخ غير المُحذف يبقى سليمًا + تقارير المتوقفين تعيد حسابها
//   4) getInstallmentsByContract / deleteContract لعقد محذوف أو غير موجود
//      → NotFoundError
//   5) deleteCustomer بلا deleteContracts: الزبون يُحذف وعقود تبقى
//   6) deleteCustomer مع deleteContracts: كل عقود الزبون وبنوده وأقساطه
//      تُحذف داخل نفس transaction + الإحصائيات صحيحة
//   7) change_log: entry لكل عقد وكل بند محذوف + الزبون
//   8) customers:search includeDeleted: الزبون المحذوف بعقود محفوظة يظهر
//      لصفحة العقود فقط (بشارة) — والذي حُذفت عقوده كلها يختفي نهائيًا

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// البيئة قبل أي استدعاء لـ initDatabase
const TMP = "/tmp/yasf-delete-cascade-test";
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
  deleteContract,
  getContractsByCustomer,
  getInstallmentsByContract,
} from "../backend/modules/contracts/contracts.service";
import {
  deleteCustomer,
  searchCustomers,
} from "../backend/modules/customers/customers.service";
import { getDelinquentCustomers } from "../backend/modules/reports/reports.service";
import {
  stores,
  customers,
  contracts,
  contractItems,
  installments,
} from "../db/schema";

// ============================================================
// DDL — أعمدة مطابقة لـ db/schema.ts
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
CREATE TABLE change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  table_name TEXT NOT NULL,
  operation TEXT NOT NULL,
  data TEXT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  device_id INTEGER,
  synced_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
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

const YEAR = new Date().getFullYear();
const D = 10;
let uuidSeq = 0;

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

function seedCustomer(key: string, first: string, last: string, ccp: string): number {
  const [row] = db
    .insert(customers)
    .values({
      uuid: `cust-${++uuidSeq}`,
      storeId: 1,
      firstName: first,
      lastName: last,
      ccp,
      ccpKey: "74",
      ccpNormalized: ccp.replace(/^0+/, ""),
    })
    .returning({ id: customers.id })
    .all();
  return row.id;
}

function seedContract(
  customerId: number,
  sequence: number,
  items: { amount: number; offsets: { off: number; status: string }[] }[]
): number {
  const [crow] = db
    .insert(contracts)
    .values({
      uuid: `contract-${++uuidSeq}`,
      storeId: 1,
      customerId,
      year: YEAR,
      sequence,
      status: "active",
    })
    .returning({ id: contracts.id })
    .all();
  const contractId = crow.id;

  items.forEach((item, i) => {
    const offs = item.offsets.map((o) => o.off);
    const first = Math.min(...offs);
    const last = Math.max(...offs);
    const [irow] = db
      .insert(contractItems)
      .values({
        uuid: `item-${++uuidSeq}`,
        storeId: 1,
        contractId,
        productNameSnapshot: "ثلاجة فريجيدار",
        sellingPrice: item.amount * item.offsets.length,
        amount: item.amount,
        nbrEcheance: item.offsets.length,
        jourPrel: D,
        ddebut: shiftMonthIso(first, D),
        dfin: shiftMonthIso(last, D),
        reference: `FP${String(YEAR).slice(-2)}${String(sequence).padStart(4, "0")}${i + 1}`,
        suffix: i + 1,
      })
      .returning({ id: contractItems.id })
      .all();

    item.offsets
      .sort((a, b) => a.off - b.off)
      .forEach((o, k) => {
        const due = shiftMonthIso(o.off, D);
        db.insert(installments)
          .values({
            uuid: `inst-${++uuidSeq}`,
            storeId: 1,
            contractItemId: irow.id,
            contractId,
            customerId,
            customerCcpSnapshot: "0012345678",
            customerCcpKeySnapshot: "74",
            customerNameSnapshot: "زبون الاختبار",
            amount: item.amount,
            reference: `FP${String(YEAR).slice(-2)}${String(sequence).padStart(4, "0")}${i + 1}`,
            jourPrel: D,
            sortOrder: k + 1,
            dueDate: due,
            dueMonth: Number(due.slice(5, 7)),
            dueYear: Number(due.slice(0, 4)),
            status: o.status,
          })
          .run();
      });
  });

  return contractId;
}

// زبون A: عقدان — A0 (بندان: 3 أقساط + 1) و A1 (بند واحد: قسط متأخر واحد)
const custA = seedCustomer("A", "Ahmed", "Benali", "0012345678");
const contractA0 = seedContract(custA, 1, [
  {
    amount: 8000,
    offsets: [
      { off: -3, status: "pending" },
      { off: -2, status: "pending" },
      { off: -1, status: "deducted" },
    ],
  },
  { amount: 8000, offsets: [{ off: 1, status: "pending" }] },
]);
const contractA1 = seedContract(custA, 2, [
  { amount: 5000, offsets: [{ off: -4, status: "pending" }] },
]);

// زبون B: عقد واحد ببند وأقساط متأخرة
const custB = seedCustomer("B", "Said", "Amrani", "0087654321");
const contractB0 = seedContract(custB, 3, [
  {
    amount: 10000,
    offsets: [
      { off: -2, status: "pending" },
      { off: -1, status: "pending" },
    ],
  },
]);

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
    if (detail !== undefined) console.log("     ", JSON.stringify(detail, null, 2));
  }
}

function flags(table: string, id: number) {
  const t =
    table === "customers"
      ? customers
      : table === "contracts"
        ? contracts
        : table === "items"
          ? contractItems
          : installments;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (db.select().from(t as any).where(eqId(t as any, id)).all() as any[])[0];
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function eqId(t: any, id: number) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { eq } = require("drizzle-orm") as any;
  return eq(t.id, id);
}

async function run() {
  console.log("→ زبونان، 3 عقود، 4 بنود، 8 أقساط");

  // ---------- 1) الوضع قبل الحذف ----------
  console.log("\n[1] التقارير قبل الحذف — الزبونان موجودان");
  const before = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 1, pageSize: 100 },
    session as never
  );
  check("الزبونان في قائمة المتوقفين", before.total === 2, before.items);
  check(
    "متبقي A = 2 متأخر×8000 + قادم×8000 + 5000 = 29000",
    before.items.find((x) => x.customerId === custA)?.remainingAmount === 29000,
    before.items.find((x) => x.customerId === custA)
  );

  // ---------- 2) حذف العقد A0 ----------
  console.log("\n[2] deleteContract(A0) — عقد ببنوده وأقساطه");
  const resA0 = await deleteContract(contractA0, session as never);
  check(
    "الإحصائيات: itemsDeleted=2, installmentsDeleted=4",
    resA0.itemsDeleted === 2 && resA0.installmentsDeleted === 4,
    resA0
  );
  const c0 = flags("contracts", contractA0);
  check("العقد A0: deletedAt مملوء + status=cancelled", !!c0.deletedAt && c0.status === "cancelled", c0);
  const a0Items = db
    .select()
    .from(contractItems)
    .where(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (require("drizzle-orm") as any).eq(contractItems.contractId, contractA0)
    )
    .all();
  check(
    "بنود A0: كلها deletedAt + status=cancelled",
    a0Items.every((it) => it.deletedAt && it.status === "cancelled"),
    a0Items
  );
  const a0Inst = db
    .select()
    .from(installments)
    .where(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (require("drizzle-orm") as any).eq(installments.contractId, contractA0)
    )
    .all();
  check(
    "أقساط A0: كلها deletedAt (4 أقساط — منها المقتطع deducted)",
    a0Inst.length === 4 && a0Inst.every((i) => i.deletedAt),
    a0Inst
  );
  check(
    "status الأقساط لم يتغيّر (بلا cancelled في enum الأقساط)",
    a0Inst.every((i) => i.status === "pending" || i.status === "deducted"),
    a0Inst.map((i) => i.status)
  );

  // ---------- 3) العقد الأخ سليم + التقرير أعاد الحساب ----------
  console.log("\n[3] العقد الأخ غير المتأثر + إعادة حساب التقرير");
  const c1 = flags("contracts", contractA1);
  check("العقد A1: deletedAt لا يزال null + status=active", !c1.deletedAt && c1.status === "active", c1);
  const contractsOfA = await getContractsByCustomer(custA, session as never);
  check(
    "عقود A المتبقية: العقد A1 فقط",
    contractsOfA.length === 1 && contractsOfA[0].id === contractA1,
    contractsOfA
  );
  const after = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 1, pageSize: 100 },
    session as never
  );
  const aAfter = after.items.find((x) => x.customerId === custA);
  check(
    "متوقفون: A بمتبقي 5000 فقط (مرجع عقد واحد)، B كما هو",
    after.total === 2 &&
      aAfter?.remainingAmount === 5000 &&
      aAfter.contractRefs.length === 1 &&
      after.items.find((x) => x.customerId === custB)?.remainingAmount === 20000,
    { after: after.items, aAfter }
  );

  // ---------- 4) قنوات القراءة/الحذف على عقد مفقود ----------
  console.log("\n[4] عقد محذوف/غير موجود → NotFoundError");
  let threw = false;
  try {
    await getInstallmentsByContract(contractA0, session as never);
  } catch (e) {
    threw = true;
  }
  check("getInstallmentsByContract لعقد محذوف → يرمي", threw);
  threw = false;
  try {
    await deleteContract(9999, session as never);
  } catch (e) {
    threw = true;
  }
  check("deleteContract لمعرّف غير موجود → يرمي", threw);

  // ---------- 5) حذف زبون B بلا عقوده ----------
  console.log("\n[5] deleteCustomer(B, deleteContracts=false)");
  const resB = await deleteCustomer(custB, session as never, false);
  check("الإحصائيات صفرية (لا عقود محذوفة)", resB.contractsDeleted === 0 && resB.itemsDeleted === 0 && resB.installmentsDeleted === 0, resB);
  const bCust = flags("customers", custB);
  check("الزبون B: deletedAt مملوء + isActive=false", !!bCust.deletedAt && bCust.isActive === false, bCust);
  const bContract = flags("contracts", contractB0);
  check("عقد B0 بقى سليمًا (deletedAt=null, status=active)", !bContract.deletedAt && bContract.status === "active", bContract);
  const bInst = db
    .select()
    .from(installments)
    .where(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (require("drizzle-orm") as any).eq(installments.customerId, custB)
    )
    .all();
  check("أقساط B بقيت بلا علامة حذف (سجلات تاريخية)", bInst.length === 2 && bInst.every((i) => !i.deletedAt), bInst);

  // ---------- 6) حذف زبون A مع عقوده ----------
  console.log("\n[6] deleteCustomer(A, deleteContracts=true)");
  const resA = await deleteCustomer(custA, session as never, true);
  check("الإحصائيات: contractsDeleted=1, itemsDeleted=1, installmentsDeleted=1", resA.contractsDeleted === 1 && resA.itemsDeleted === 1 && resA.installmentsDeleted === 1, resA);
  const aCust = flags("customers", custA);
  check("الزبون A: deletedAt مملوء", !!aCust.deletedAt, aCust);
  const a1After = flags("contracts", contractA1);
  check("العقد A1: deletedAt + status=cancelled", !!a1After.deletedAt && a1After.status === "cancelled", a1After);
  const a1Inst = db
    .select()
    .from(installments)
    .where(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (require("drizzle-orm") as any).eq(installments.contractId, contractA1)
    )
    .all();
  check("أقساط A1: علامة حذف", a1Inst.length === 1 && !!a1Inst[0].deletedAt, a1Inst);
  const contractsAfterDel = await getContractsByCustomer(custA, session as never);
  check("عقود A بعد الحذف: لا شيء", contractsAfterDel.length === 0, contractsAfterDel);

  // ---------- 7) التقرير النهائي ----------
  console.log("\n[7] التقارير بعد الحذف الكامل");
  const final = await getDelinquentCustomers(
    { severity: "all", months: 0, page: 1, pageSize: 100 },
    session as never
  );
  // A اختفى (عقود محذوفة)، وB يبقى مقصودًا: خيار «الإبقاء على عقوده»
  // يحفظ أقساطه كسجلات تاريخية حية في القاعدة — سلوك ما قبل التغيير نفسه.
  const finalB = final.items.find((x) => x.customerId === custB);
  check(
    "المتوقفون: A اختفى، B يبقى بعقوده المحفوظة (متبقي 20000)",
    final.total === 1 && finalB?.remainingAmount === 20000,
    final
  );

  // ---------- 8) change_log ----------
  console.log("\n[8] change_log");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { eq, and } = require("drizzle-orm") as any;
  const { changeLog } = require("../db/schema") as any;
  const delCount = (table: string) =>
    db
      .select()
      .from(changeLog)
      .where(and(eq(changeLog.tableName, table), eq(changeLog.operation, "delete")))
      .all().length;
  check("change_log contracts: 2 (A0 + A1)", delCount("contracts") === 2, delCount("contracts"));
  check("change_log contract_items: 3", delCount("contract_items") === 3, delCount("contract_items"));
  check("change_log customers: 2", delCount("customers") === 2, delCount("customers"));
  check("change_log installments: 0 (لا entries للأقساط — cascade يغطيها)", delCount("installments") === 0, delCount("installments"));

  // ---------- 9) البحث includeDeleted — عقود الزبون المحذوف تبقى قابلة للتصفح ----------
  // صفحة العقود تمرر includeDeleted=true: يظهر الزبون المحذوف الذي ما زال
  // يملك عقدًا غير محذوف (B بخيار «الإبقاء على عقوده») — أما A (حُذفت
  // عقوده كلها) فيختفي حتى من هذه القائمة. بدون الخيار: القائمة نظيفة.
  console.log("\n[9] customers:search — includeDeleted (صفحة العقود)");
  const plain = await searchCustomers(
    { query: "", page: 1, pageSize: 30, includeDeleted: false },
    session as never
  );
  check("بدون includeDeleted: الزبونان محذوفان → القائمة فارغة", plain.total === 0, plain);

  const incl = await searchCustomers(
    { query: "", page: 1, pageSize: 30, includeDeleted: true },
    session as never
  );
  check(
    "مع includeDeleted: B فقط (عقد محفوظ) وليس A (عقود محذوفة)",
    incl.total === 1 && incl.items[0]?.id === custB && incl.items[0]?.deletedAt != null,
    incl
  );

  const byToken = await searchCustomers(
    { query: "Said", page: 1, pageSize: 30, includeDeleted: true },
    session as never
  );
  check(
    "البحث بالاسم مع includeDeleted: B يُعثر عليه رغم حذفه",
    byToken.total === 1 && byToken.items[0]?.id === custB,
    byToken
  );

  const goneA = await searchCustomers(
    { query: "Ahmed", page: 1, pageSize: 30, includeDeleted: true },
    session as never
  );
  check(
    "A لا يعود حتى مع includeDeleted — لا يملك أي عقد غير محذوف",
    goneA.total === 0,
    goneA
  );

  // ============================================================
  console.log(`\n${failures === 0 ? "✓ كل الفحوصات ناجحة" : `✗ ${failures} فحص فاشل`}`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error("فشل تشغيل الاختبار:", e);
  process.exit(1);
});
