// scripts/test-export-new-customers.ts
// اختبار فعلي لاختيار صفوف ETAT BALAYAGE للزبائن الجدد (debits.service →
// collectNewCustomersBalayageRows) على SQLite حقيقية.
// المواصفة: الأعمدة = نفس أعمدة الملف السابق (14 عمودًا — تُختبر في
// test-export-balayage-file.ts)، البيانات = بنود العقود التي بدأت
// (ddebut) في الشهر المحدد.
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs --require scripts/electron-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 npx tsx scripts/test-export-new-customers.ts

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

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
import { collectNewCustomersBalayageRows } from "../backend/modules/debits/debits.service";
import { stores, categories, customers, contracts, contractItems } from "../db/schema";

// DDL مطابق لـ db/schema.ts + installments/change_log (فهارس initDatabase)
const DDL = `
CREATE TABLE stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL, name TEXT NOT NULL,
  ccp TEXT NOT NULL, ccp_key TEXT NOT NULL, address TEXT, phone TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL, ccp_account TEXT NOT NULL, ccp_key TEXT NOT NULL,
  notes TEXT, is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1, device_id INTEGER);
CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL, last_name TEXT NOT NULL,
  ccp TEXT NOT NULL, ccp_key TEXT NOT NULL, ccp_normalized TEXT NOT NULL,
  phone TEXT, address TEXT, notes TEXT, is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1, device_id INTEGER);
CREATE TABLE contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  year INTEGER NOT NULL, sequence INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', notes TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1, device_id INTEGER);
CREATE TABLE contract_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL,
  store_id INTEGER NOT NULL,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  product_id INTEGER, category_id INTEGER,
  product_name_snapshot TEXT NOT NULL, product_cost_price_snapshot REAL,
  selling_price REAL NOT NULL, amount REAL NOT NULL,
  nbr_echeance INTEGER NOT NULL, jour_prel INTEGER NOT NULL,
  ddebut TEXT NOT NULL, dfin TEXT NOT NULL, reference TEXT NOT NULL,
  suffix INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1, device_id INTEGER);
CREATE TABLE installments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL, store_id INTEGER NOT NULL,
  contract_item_id INTEGER NOT NULL REFERENCES contract_items(id) ON DELETE CASCADE,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  customer_ccp_snapshot TEXT NOT NULL, customer_ccp_key_snapshot TEXT NOT NULL,
  customer_name_snapshot TEXT NOT NULL, amount REAL NOT NULL, reference TEXT NOT NULL,
  jour_prel INTEGER NOT NULL, sort_order INTEGER NOT NULL, due_date TEXT NOT NULL,
  due_month INTEGER NOT NULL, due_year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', poste_reference TEXT,
  processed_at TEXT, processed_date TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  deleted_at TEXT, version INTEGER NOT NULL DEFAULT 1, device_id INTEGER,
  split_parent_id INTEGER, split_index INTEGER, split_total INTEGER);
CREATE TABLE change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL,
  table_name TEXT NOT NULL, operation TEXT NOT NULL, data TEXT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  device_id INTEGER, synced_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP));
`;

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
  .values({ uuid: "cat-1", storeId: 1, name: "فئة الوكيل", ccpAccount: "0055555555", ccpKey: "74" })
  .run();
let uuidSeq = 0;
const NOW = new Date();
const Y = NOW.getFullYear();
const M = NOW.getMonth() + 1;
const MM = String(M).padStart(2, "0");
const prev = new Date(NOW.getFullYear(), NOW.getMonth() - 1, 15);
const PY = prev.getFullYear();
const PM = prev.getMonth() + 1;
const PMM = String(PM).padStart(2, "0");

function monthAt(day: number): string {
  return `${Y}-${MM}-${String(day).padStart(2, "0")}`;
}
// dfin = ddebut + (nbrEcheance - 1) شهرًا
function dfinOf(ddebut: string, months: number): string {
  const d = new Date(ddebut.slice(0, 10) + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months - 1);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

interface SeedItem {
  amount: number; nbrEcheance: number; ddebut: string;
  categoryId?: number; status?: "active" | "cancelled"; deleted?: boolean;
}

function seedCustomer(name: string, opts: { storeId?: number; deletedAt?: string } = {}) {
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
      createdAt: `${Y}-01-01 10:00:00`, // تسجيل قديم عمدًا — الاختيار بـ ddebut
      deletedAt: opts.deletedAt ?? null,
    })
    .returning({ id: customers.id, ccp: customers.ccp, ccpKey: customers.ccpKey })
    .all();
  return { ...row, lastName: "بن_" + name, firstName: name };
}

function seedContract(
  customerId: number,
  sequence: number,
  opts: { storeId?: number; status?: "active" | "completed" | "cancelled"; deleted?: boolean; items: SeedItem[] }
): { id: number; itemRefs: string[] } {
  const storeId = opts.storeId ?? 1;
  const [crow] = db
    .insert(contracts)
    .values({
      uuid: `contract-${++uuidSeq}`,
      storeId,
      customerId,
      year: Y,
      sequence,
      status: opts.status ?? "active",
      deletedAt: opts.deleted ? "2020-01-01 00:00:00" : null,
    })
    .returning({ id: contracts.id })
    .all();
  const itemRefs: string[] = [];
  opts.items.forEach((item, i) => {
    const reference = `FP${String(Y).slice(-2)}${String(sequence).padStart(4, "0")}${i + 1}`;
    itemRefs.push(reference);
    db.insert(contractItems)
      .values({
        uuid: `item-${++uuidSeq}`,
        storeId,
        contractId: crow.id,
        categoryId: item.categoryId ?? null,
        productNameSnapshot: "ثلاجة فريجيدار",
        sellingPrice: item.amount * item.nbrEcheance,
        amount: item.amount,
        nbrEcheance: item.nbrEcheance,
        jourPrel: 10,
        ddebut: item.ddebut,
        dfin: dfinOf(item.ddebut, item.nbrEcheance),
        reference,
        suffix: i + 1,
        status: item.status ?? "active",
        deletedAt: item.deleted ? "2020-01-01 00:00:00" : null,
      })
      .run();
  });
  return { id: crow.id, itemRefs };
}

// زبائن الشهر الحالي (بدؤوا عقودهم هذا الشهر)
const custA1 = seedCustomer("AMAR");
const a1 = seedContract(custA1.id, 1, {
  items: [
    { amount: 10000, nbrEcheance: 12, ddebut: monthAt(5) },
    // ddebut بصيغة ISO مع T (احتمال تخزين آخر)
    { amount: 5000, nbrEcheance: 6, ddebut: `${Y}-${MM}-08T09:00:00.000Z`, categoryId: 1 },
  ],
});
const custA2 = seedCustomer("SAID");
const a2 = seedContract(custA2.id, 2, {
  items: [
    { amount: 8000, nbrEcheance: 10, ddebut: monthAt(12) },
    { amount: 4000, nbrEcheance: 8, ddebut: monthAt(28) },
  ],
});

// المستبعدون: الشهر السابق / زبون محذوف / عقد محذوف / بند محذوف /
// بند ملغى / عقد ملغى / محل آخر
const custPrev = seedCustomer("OLD");
const prevC = seedContract(custPrev.id, 3, {
  items: [{ amount: 9000, nbrEcheance: 4, ddebut: `${PY}-${PMM}-08` }],
});
seedContract(seedCustomer("DELC", { deletedAt: "2020-01-02 00:00:00" }).id, 4, {
  items: [{ amount: 7000, nbrEcheance: 2, ddebut: monthAt(6) }],
});
seedContract(seedCustomer("DELCN").id, 5, {
  deleted: true,
  items: [{ amount: 6000, nbrEcheance: 2, ddebut: monthAt(6) }],
});
seedContract(seedCustomer("DELI").id, 6, {
  items: [{ amount: 5000, nbrEcheance: 2, ddebut: monthAt(6), deleted: true }],
});
seedContract(seedCustomer("CANI").id, 7, {
  items: [{ amount: 4500, nbrEcheance: 2, ddebut: monthAt(9), status: "cancelled" }],
});
seedContract(seedCustomer("CANC").id, 8, {
  status: "cancelled",
  items: [{ amount: 3500, nbrEcheance: 2, ddebut: monthAt(9) }],
});
const custOST = seedCustomer("OST", { storeId: 2 });
seedContract(custOST.id, 9, {
  storeId: 2,
  items: [{ amount: 6000, nbrEcheance: 2, ddebut: monthAt(6) }],
});

const session = {
  token: "test", userId: 1, role: "owner" as const,
  permissions: [] as string[], storeId: 1, lastActivityAt: 0,
};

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

const thisMonth = { month: M, year: Y };
const prevMonth = { month: PM, year: PY };

console.log("\n[1] فلترة الشهر — بنود ddebut في الشهر الحالي فقط");
const rows = collectNewCustomersBalayageRows(thisMonth, session as never);
check("أربعة صفوف فقط (بندي AMAR + بندي SAID)", rows.length === 4, rows.map((r) => r.contractItem.reference));
check(
  "المستبعدون غائبون (الشهر السابق/المحذوف/الملغى/المحل الآخر)",
  !rows.some((r) =>
    ["بن_OLD", "بن_DELC", "بن_DELCN", "بن_DELI", "بن_CANI", "بن_CANC", "بن_OST"].includes(r.customer.lastName)
  ),
  rows.map((r) => r.customer.lastName)
);
const prevRows = collectNewCustomersBalayageRows(prevMonth, session as never);
check(
  "الشهر السابق: صف واحد (بند OLD الذي بدأ فيه)",
  prevRows.length === 1 && prevRows[0].customer.lastName === "بن_OLD" && prevRows[0].contractItem.reference === prevC.itemRefs[0],
  prevRows
);

console.log("\n[2] تنسيقا ddebut يُلتقطان (سادة + ISO مع T)");
const refs = rows.map((r) => r.contractItem.reference);
check("بند AMAR السائد (يوم 5) موجود", refs.includes(a1.itemRefs[0]), refs);
check("بند AMAR بصيغة ISO مع T (يوم 8) موجود", refs.includes(a1.itemRefs[1]), refs);

console.log("\n[3] صف لكل بند — زبون ببندَين = سطران");
const amarRows = rows.filter((r) => r.customer.lastName === "بن_AMAR");
check("AMAR له سطران بنفس CompteA", amarRows.length === 2 && amarRows.every((r) => r.customer.ccp === custA1.ccp), amarRows);

console.log("\n[4] قيم صف BALAYAGE (المبلغ/المرجع/التواريخ/الأقساط)");
const amar1 = amarRows.find((r) => r.contractItem.reference === a1.itemRefs[0])!;
check(
  "بند AMAR الأول: CompteA/CLE/NOM/PRENOM/MontantVo/المرجع صحيحة",
  amar1.customer.ccp === custA1.ccp &&
    amar1.customer.ccpKey === custA1.ccpKey &&
    amar1.customer.lastName === "بن_AMAR" &&
    amar1.customer.firstName === "AMAR" &&
    amar1.contractItem.amount === 10000 &&
    amar1.contractItem.nbrEcheance === 12 &&
    amar1.contractItem.jourPrel === 10,
  amar1
);
check(
  "DDebut داخل الشهر المحدد وDFin مطابق للبند",
  amar1.contractItem.ddebut === monthAt(5) && amar1.contractItem.dfin === dfinOf(monthAt(5), 12),
  amar1.contractItem
);
const said1 = rows.find((r) => r.contractItem.reference === a2.itemRefs[0])!;
check(
  "SAID: MontantVo من البند نفسه (8000) والمرجع = مرجع البند",
  said1.contractItem.amount === 8000 && said1.contractItem.reference === a2.itemRefs[0],
  said1
);

console.log("\n[5] توجيه CompteB — الفئة أو المحل");
const amar2 = amarRows.find((r) => r.contractItem.reference === a1.itemRefs[1])!;
check(
  "بند بفئة → CompteB = حساب الفئة (0055555555/74)",
  amar2.store.ccp === "0055555555" && amar2.store.ccpKey === "74",
  amar2.store
);
check(
  "بند بلا فئة → CompteB = حساب المحل (0012345678/12)",
  amar1.store.ccp === "0012345678" && amar1.store.ccpKey === "12",
  amar1.store
);

console.log("\n[6] فلتر الفئة");
const catRows = collectNewCustomersBalayageRows({ ...thisMonth, categoryId: 1 }, session as never);
check(
  "فئة الوكيل: صف واحد فقط (بند AMAR الثاني)",
  catRows.length === 1 && catRows[0].contractItem.reference === a1.itemRefs[1],
  catRows.map((r) => r.contractItem.reference)
);
const noCatRows = collectNewCustomersBalayageRows({ ...thisMonth, categoryId: 999 }, session as never);
check("فئة غير موجودة → قائمة فارغة", noCatRows.length === 0, noCatRows);

console.log("\n[7] الترتيب — اللقب ثم الاسم ثم المرجع");
const ordered = rows.map((r) => `${r.customer.lastName}/${r.contractItem.reference}`);
check(
  "الترتيب ثابت (بن_AMAR أولاً بمرجعيه ثم بن_SAID)",
  JSON.stringify(ordered) ===
    JSON.stringify([
      `بن_AMAR/${a1.itemRefs[0]}`,
      `بن_AMAR/${a1.itemRefs[1]}`,
      `بن_SAID/${a2.itemRefs[0]}`,
      `بن_SAID/${a2.itemRefs[1]}`,
    ]),
  ordered
);

console.log("\n[8] شهر بلا بدايات عقود → []");
const emptyRows = collectNewCustomersBalayageRows({ month: 1, year: 2020 }, session as never);
check("الشهر 2020-01 بلا بنود → []", emptyRows.length === 0, emptyRows);

console.log("\n────────────────────────────");
if (failures === 0) {
  console.log("كل الفحوص ناجحة ✔");
} else {
  console.log(`فشل ${failures} فحصًا ✗`);
  process.exit(1);
}
