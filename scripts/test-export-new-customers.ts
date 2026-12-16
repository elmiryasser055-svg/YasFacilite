// scripts/test-export-new-customers.ts
// اختبار فعلي لتصدير الزبائن الحديثو التسجيل (debits.service →
// collectNewCustomers + excelExport.exportNewCustomers) على SQLite حقيقية.
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs --require scripts/electron-stub.cjs" BETTER_SQLITE3_DIR=/tmp/bsql3 npx tsx scripts/test-export-new-customers.ts
//
// السيناريوهات:
//   1) فلترة الفترة: زبائن الشهر الحالي فقط يظهرون — زبون الشهر السابق لا يظهر
//   2) تنسيقا createdAt كلاهما يُلتقطان (ISO مع T من toISOString، ومع
//      فراغ من CURRENT_TIMESTAMP الافتراضي)
//   3) الزبون المحذوف ناعمًا مستبعد + زبون محل آخر مستبعد
//   4) الإحصائيات: عدد العقود المميزة + Σ amount + Σ amount×nbrEcheance
//      — وزبون بلا عقود = أصفار
//   5) فلتر الفئة: زبون بلا بند في الفئة يُستبعد، وزبون ببند في الفئة يظهر،
//      وفئة بلا بنود → قائمة فارغة
//   6) الترتيب: الأحدث تسجيلًا أولًا
//   7) ملف xlsx: الترويسة العشرية + صف البيانات الأول (CCP بنص كامل
//      مع الأصفار البادئة + التاريخ + الأرقام)

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// البيئة قبل أي استدعاء لـ initDatabase
const TMP = "/tmp/yasf-export-new-customers-test";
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
import { collectNewCustomers } from "../backend/modules/debits/debits.service";
import { exportNewCustomers } from "../backend/lib/excelExport";
import {
  stores,
  categories,
  customers,
  contracts,
  contractItems,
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
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ccp_account TEXT NOT NULL,
  ccp_key TEXT NOT NULL,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  device_id INTEGER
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
db.insert(stores)
  .values({ uuid: "store-2", name: "المحل الآخر", ccp: "0098765432", ccpKey: "34" })
  .run();

db.insert(categories)
  .values({
    uuid: "cat-1",
    storeId: 1,
    name: "فئة الوكيل",
    ccpAccount: "0055555555",
    ccpKey: "74",
  })
  .run();

let uuidSeq = 0;
const NOW = new Date();
const Y = NOW.getFullYear();
const M = NOW.getMonth() + 1;
// الشهر السابق (يقبل الهبوط عبر السنة)
const prev = new Date(NOW.getFullYear(), NOW.getMonth() - 1, 15);
const PY = prev.getFullYear();
const PM = prev.getMonth() + 1;

// createdAt بصيغة ISO مع T (ما يكتبه customers.service عبر toISOString)
function isoAt(day: number, hour = 10): string {
  return `${Y}-${String(M).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`;
}
// createdAt بصيغة CURRENT_TIMESTAMP (فراغ — القيمة الافتراضية في SQLite)
function sqlAt(day: number): string {
  return `${Y}-${String(M).padStart(2, "0")}-${String(day).padStart(2, "0")} 10:00:00`;
}
function prevMonthAt(day: number): string {
  return `${PY}-${String(PM).padStart(2, "0")}-${String(day).padStart(2, "0")} 10:00:00`;
}

interface SeedCustomerOpts {
  storeId?: number;
  createdAt?: string;
  deletedAt?: string;
  phone?: string;
  address?: string;
}

function seedCustomer(name: string, opts: SeedCustomerOpts = {}): number {
  const [row] = db
    .insert(customers)
    .values({
      uuid: `cust-${++uuidSeq}`,
      storeId: opts.storeId ?? 1,
      firstName: name,
      lastName: "بن_" + name,
      ccp: "00123456" + String(uuidSeq).padStart(2, "0"),
      ccpKey: "74",
      ccpNormalized: "123456" + String(uuidSeq),
      phone: opts.phone ?? null,
      address: opts.address ?? null,
      createdAt: opts.createdAt ?? sqlAt(1),
      deletedAt: opts.deletedAt ?? null,
    })
    .returning({ id: customers.id })
    .all();
  return row.id;
}

function seedContract(
  customerId: number,
  sequence: number,
  items: { amount: number; nbrEcheance: number; categoryId?: number; deleted?: boolean }[]
): number {
  const [crow] = db
    .insert(contracts)
    .values({
      uuid: `contract-${++uuidSeq}`,
      storeId: 1,
      customerId,
      year: Y,
      sequence,
      status: "active",
    })
    .returning({ id: contracts.id })
    .all();
  items.forEach((item, i) => {
    db.insert(contractItems)
      .values({
        uuid: `item-${++uuidSeq}`,
        storeId: 1,
        contractId: crow.id,
        categoryId: item.categoryId ?? null,
        productNameSnapshot: "ثلاجة فريجيدار",
        sellingPrice: item.amount * item.nbrEcheance,
        amount: item.amount,
        nbrEcheance: item.nbrEcheance,
        jourPrel: 10,
        ddebut: `${Y}-${String(M).padStart(2, "0")}-05`,
        dfin: `${Y}-${String(M).padStart(2, "0")}-05`,
        reference: `FP${String(Y).slice(-2)}${String(sequence).padStart(4, "0")}${i + 1}`,
        suffix: i + 1,
        deletedAt: item.deleted ? "2020-01-01 00:00:00" : null,
      })
      .run();
  });
  return crow.id;
}

// زبائن الشهر الحالي (الترتيب حسب createdAt تنازليًا: N2 ثم CAT ثم N1 ثم N3)
const custN2 = seedCustomer("N2", {
  createdAt: isoAt(20), // تنسيق ISO مع T
  phone: "0555123456",
  address: "شارع ديدوش مراد، الجزائر",
});
seedContract(custN2, 1, [{ amount: 10000, nbrEcheance: 4 }]); // شهري 10000، إجمالي 40000

const custN1 = seedCustomer("N1", {
  createdAt: isoAt(3), // تنسيق ISO مع T
});
seedContract(custN1, 2, [
  { amount: 8000, nbrEcheance: 6 },
  { amount: 5000, nbrEcheance: 3, categoryId: 1 },
]);
seedContract(custN1, 3, [{ amount: 2000, nbrEcheance: 2 }]); // عقد ثانٍ
// شهري = 8000+5000+2000 = 15000، إجمالي = 48000+15000+4000 = 67000، عقدان

const custN3 = seedCustomer("N3", { createdAt: sqlAt(1) }); // بلا عقود — أصفار

// الزبائن الذين يجب استبعادهم
seedCustomer("OLD", { createdAt: prevMonthAt(10) }); // الشهر السابق
seedContract(
  seedCustomer("OLDC", { createdAt: prevMonthAt(11) }),
  4,
  [{ amount: 9000, nbrEcheance: 2 }]
);
seedCustomer("DEL", { createdAt: isoAt(15), deletedAt: sqlAt(16) }); // محذوف ناعمًا
seedContract(
  seedCustomer("DELC", { createdAt: isoAt(15), deletedAt: sqlAt(16) }),
  5,
  [{ amount: 7000, nbrEcheance: 2 }]
);
seedCustomer("OST", { storeId: 2, createdAt: isoAt(15) }); // محل آخر
seedContract(
  seedCustomer("OSTC", { storeId: 2, createdAt: isoAt(15) }),
  6,
  [{ amount: 6000, nbrEcheance: 2 }]
);

// زبون الفئة — بند واحد في الفئة 1 داخل الشهر الحالي
const custCat = seedCustomer("CAT", { createdAt: isoAt(12) });
seedContract(custCat, 7, [{ amount: 4000, nbrEcheance: 5, categoryId: 1 }]);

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

async function run() {
  const thisMonth = { month: M, year: Y };
  const prevMonth = { month: PM, year: PY };

  // ---------- 1) فلترة الفترة ----------
  console.log("\n[1] فلترة الفترة — زبائن الشهر الحالي فقط");
  const rows = collectNewCustomers(thisMonth, session as never);
  check(
    "أربعة زبائن فقط (N2 يوم 20، CAT يوم 12، N1 يوم 3، N3 يوم 1)",
    rows.length === 4,
    rows.map((r) => r.lastName)
  );
  const names = rows.map((r) => r.lastName);
  check(
    "الترتيب: الأحدث أولًا (N2، CAT، N1، N3)",
    JSON.stringify(names) === JSON.stringify(["بن_N2", "بن_CAT", "بن_N1", "بن_N3"]),
    names
  );

  console.log("\n[2] تنسيقا createdAt يُلتقطان (ISO مع T + فراغ)");
  check(
    "N2 (ISO مع T) موجود",
    names.includes("بن_N2"),
    names
  );
  check(
    "N3 (CURRENT_TIMESTAMP بفراغ) موجود",
    names.includes("بن_N3"),
    names
  );

  console.log("\n[3] الاستبعادات — المحذوف والمحل الآخر والشهر السابق");
  const prevRows = collectNewCustomers(prevMonth, session as never);
  check("الشهر السابق: زبونان (OLD و OLDC)", prevRows.length === 2, prevRows);
  check(
    "لا أحد من المستبعدين في الشهر الحالي",
    !rows.some((r) => ["بن_OLD", "بن_OLDC", "بن_DEL", "بن_DELC", "بن_OST", "بن_OSTC"].includes(r.lastName)),
    rows
  );

  // ---------- 4) الإحصائيات ----------
  console.log("\n[4] الإحصائيات لكل زبون");
  const n1 = rows.find((r) => r.lastName === "بن_N1")!;
  check(
    "N1: عقدان، شهري 15000، إجمالي 67000",
    n1.contractsCount === 2 && n1.monthlyTotal === 15000 && n1.totalAmount === 67000,
    n1
  );
  const n2 = rows.find((r) => r.lastName === "بن_N2")!;
  check(
    "N2: عقد واحد، شهري 10000، إجمالي 40000 + الهاتف والعنوان",
    n2.contractsCount === 1 &&
      n2.monthlyTotal === 10000 &&
      n2.totalAmount === 40000 &&
      n2.phone === "0555123456" &&
      n2.address === "شارع ديدوش مراد، الجزائر",
    n2
  );
  const n3 = rows.find((r) => r.lastName === "بن_N3")!;
  check(
    "N3: بلا عقود — عقد 0، شهري 0، إجمالي 0",
    n3.contractsCount === 0 && n3.monthlyTotal === 0 && n3.totalAmount === 0,
    n3
  );

  // ---------- 5) فلتر الفئة ----------
  console.log("\n[5] فلتر الفئة");
  const catRows = collectNewCustomers({ ...thisMonth, categoryId: 1 }, session as never);
  check(
    "فئة الوكيل: زبونان (N1 لديه بند بالفئة + CAT)",
    catRows.length === 2 &&
      catRows.map((r) => r.lastName).sort().join(",") === "بن_CAT,بن_N1",
    catRows
  );
  const noCatRows = collectNewCustomers({ ...thisMonth, categoryId: 999 }, session as never);
  check("فئة غير موجودة → قائمة فارغة", noCatRows.length === 0, noCatRows);

  // ---------- 6) ملف xlsx ----------
  console.log("\n[6] ملف xlsx — الترويسة وصف البيانات");
  const buffer = await exportNewCustomers({
    rows,
    exportDate: new Date(),
  });
  check("الملف غير فارغ", buffer.length > 1000, buffer.length);

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet("Nouveaux clients")!;
  check("الورقة موجودة", !!ws, wb.worksheets.map((w) => w.name));
  const headers = (ws.getRow(1).values as unknown[]).slice(1);
  check(
    "الترويسة العشرية صحيحة",
    JSON.stringify(headers) ===
      JSON.stringify([
        "Date inscription",
        "NOM",
        "PRENOM",
        "CCP",
        "CLE",
        "Téléphone",
        "Adresse",
        "Nombre de contrats",
        "Mensualité totale",
        "Montant total",
      ]),
    headers
  );
  check(
    "عدد الصفوف = 1 ترويسة + الزبائن",
    ws.rowCount === rows.length + 1,
    ws.rowCount
  );
  const first = (ws.getRow(2).values as unknown[]).slice(1);
  check(
    "أول صف = N2 (الأحدث) — CCP نصي كامل + الهاتف",
    first[1] === "بن_N2" &&
      first[2] === "N2" &&
      String(first[3]).startsWith("001234") &&
      first[5] === "0555123456",
    first
  );

  // ---------- الخلاصة ----------
  console.log("\n────────────────────────────");
  if (failures === 0) {
    console.log("كل الفحوص ناجحة ✔");
  } else {
    console.log(`فشل ${failures} فحصًا ✗`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("خطأ غير متوقع:", err);
  process.exit(1);
});
