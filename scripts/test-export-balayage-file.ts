// scripts/test-export-balayage-file.ts
// اختبار فعلي لملف ETAT BALAYAGE للزبائن الجدد (exportNewCustomersFile
// + excelExport.exportBalayage) على SQLite حقيقية — المسار الكامل حتى
// حوار الحفظ + الترويسة الرباعية عشر نفسها.
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs --require scripts/electron-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 npx tsx scripts/test-export-balayage-file.ts
//
// السيناريوهات:
//   1) شهر بلا بدايات → exportNewCustomersFile يرمي BusinessRuleError
//   2) شهر ببنود → حوار الحفظ الملغى (stub) يرمي «تم إلغاء التصدير.»
//      — إثبات وصول الطلب ببياناته حتى الحوار
//   3) ملف xlsx: ورقة Feuil1 + الترويسة الرباعية عشر مطابقة للملف السابق
//      + صف البيانات الأول (CompteA نصي بأصفاره + MontantVo رقمي +
//      Mois Traite 0 + DDebut خلية تاريخ داخل الشهر المحدد)

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const TMP = "/tmp/yasf-export-balayage-file-test";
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
import { exportNewCustomersFile } from "../backend/modules/debits/debits.service";
import { collectNewCustomersBalayageRows } from "../backend/modules/debits/debits.export";
import { exportBalayage } from "../backend/lib/excelExport";
import {
  stores,
  categories,
  customers,
  contracts,
  contractItems,
} from "../db/schema";

// DDL — نفس الحد الأدنى في test-export-new-customers.ts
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
db.insert(categories)
  .values({
    uuid: "cat-1", storeId: 1, name: "فئة الوكيل",
    ccpAccount: "0055555555", ccpKey: "74",
  })
  .run();

let uuidSeq = 0;
const NOW = new Date();
const Y = NOW.getFullYear();
const M = NOW.getMonth() + 1;
const MM = String(M).padStart(2, "0");

function monthAt(day: number): string {
  return `${Y}-${MM}-${String(day).padStart(2, "0")}`;
}
function dfinOf(ddebut: string, months: number): string {
  const d = new Date(ddebut.slice(0, 10) + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months - 1);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

// زبون واحد ببندَين بدأ هذا الشهر: الأول بلا فئة والثاني بفئة
function seed(): { customerCcp: string; customerCcpKey: string; itemRefs: string[] } {
  const [cust] = db
    .insert(customers)
    .values({
      uuid: `cust-${++uuidSeq}`,
      storeId: 1,
      firstName: "AMAR",
      lastName: "بن_AMAR",
      ccp: "0012345601",
      ccpKey: "74",
      ccpNormalized: "12345601",
      createdAt: `${Y}-01-01 10:00:00`,
    })
    .returning({ id: customers.id, ccp: customers.ccp, ccpKey: customers.ccpKey })
    .all();
  const [crow] = db
    .insert(contracts)
    .values({
      uuid: `contract-${++uuidSeq}`,
      storeId: 1,
      customerId: cust.id,
      year: Y,
      sequence: 1,
      status: "active",
    })
    .returning({ id: contracts.id })
    .all();
  const items = [
    { amount: 10000, nbrEcheance: 12, ddebut: monthAt(5), categoryId: null as number | null },
    { amount: 5000, nbrEcheance: 6, ddebut: monthAt(8), categoryId: 1 as number | null },
  ];
  const itemRefs: string[] = [];
  items.forEach((item, i) => {
    const reference = `FP${String(Y).slice(-2)}0001${i + 1}`;
    itemRefs.push(reference);
    db.insert(contractItems)
      .values({
        uuid: `item-${++uuidSeq}`,
        storeId: 1,
        contractId: crow.id,
        categoryId: item.categoryId,
        productNameSnapshot: "ثلاجة فريجيدار",
        sellingPrice: item.amount * item.nbrEcheance,
        amount: item.amount,
        nbrEcheance: item.nbrEcheance,
        jourPrel: 10,
        ddebut: item.ddebut,
        dfin: dfinOf(item.ddebut, item.nbrEcheance),
        reference,
        suffix: i + 1,
        status: "active",
      })
      .run();
  });
  return { customerCcp: cust.ccp, customerCcpKey: cust.ccpKey, itemRefs };
}

const seeded = seed();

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

async function run() {
  const thisMonth = { month: M, year: Y };

  // ---------- 1) شهر بلا بدايات ----------
  console.log("\n[1] شهر بلا بدايات عقود → BusinessRuleError");
  let emptyErr = "";
  try {
    await exportNewCustomersFile({ month: 1, year: 2020 }, session as never);
  } catch (err) {
    emptyErr = err instanceof Error ? err.message : String(err);
  }
  check(
    "exportNewCustomersFile يرمي «لا يوجد زبائن بدأوا عقودهم خلال الشهر المحدد.»",
    emptyErr.includes("لا يوجد زبائن بدأوا عقودهم خلال الشهر المحدد"),
    emptyErr
  );

  // ---------- 2) المسار الكامل حتى حوار الحفظ ----------
  console.log("\n[2] exportNewCustomersFile ببيانات → الحوار الملغى (stub)");
  let cancelErr = "";
  try {
    await exportNewCustomersFile(thisMonth, session as never);
  } catch (err) {
    cancelErr = err instanceof Error ? err.message : String(err);
  }
  check("رسالة الإلغاء تصل (الطلب وصل حوار الحفظ)", cancelErr.includes("تم إلغاء التصدير"), cancelErr);

  // ---------- 3) ملف xlsx ----------
  console.log("\n[3] ملف xlsx — ورقة Feuil1 + الترويسة الرباعية عشر + الصفوف");
  const rows = collectNewCustomersBalayageRows(thisMonth, session as never);
  const buffer = await exportBalayage({ rows, exportDate: new Date() });
  check("الملف غير فارغ", buffer.length > 1000, buffer.length);

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet("Feuil1")!;
  check("الورقة Feuil1 موجودة (كما في الملف السابق)", !!ws, wb.worksheets.map((w) => w.name));
  const headers = (ws.getRow(1).values as unknown[]).slice(1);
  check(
    "الترويسة الرباعية عشر مطابقة للملف السابق",
    JSON.stringify(headers) ===
      JSON.stringify([
        "CompteA",
        "CLE",
        "NOM",
        "PRENOM",
        "MontantVo",
        "CompteB",
        "CLE",
        "DDebut",
        "DFin",
        "Date Creation",
        "Mois Traite",
        "Nbr echeance",
        "Jour Prel",
        "Reference",
      ]),
    headers
  );
  check("عدد الصفوف = 1 ترويسة + بنود الشهر", ws.rowCount === rows.length + 1, ws.rowCount);
  const first = (ws.getRow(2).values as unknown[]).slice(1);
  check(
    "أول صف = بن_AMAR/بنده الأول — CompteA نصي بأصفاره + MontantVo رقمي + Mois Traite 0 + CompteB حساب المحل",
    first[0] === seeded.customerCcp &&
      first[1] === seeded.customerCcpKey &&
      first[2] === "بن_AMAR" &&
      first[3] === "AMAR" &&
      first[4] === 10000 &&
      first[5] === "0012345678" &&
      first[10] === 0 &&
      first[13] === seeded.itemRefs[0],
    first
  );
  const ddebutCell = first[7];
  check(
    "DDebut خلية تاريخ داخل الشهر المحدد",
    ddebutCell instanceof Date &&
      ddebutCell.getUTCFullYear() === Y &&
      ddebutCell.getUTCMonth() + 1 === M,
    String(ddebutCell)
  );
  const second = (ws.getRow(3).values as unknown[]).slice(1);
  check(
    "الصف الثاني (بند بفئة) → CompteB = حساب الفئة (0055555555)",
    second[5] === "0055555555" && second[6] === "74",
    second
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
