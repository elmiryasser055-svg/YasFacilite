// scripts/seed.ts
// YasFacilite — بيانات أولية اختيارية للتطوير (dev فقط).
// يُنشئ محلًا تجريبيًا + مالكًا + بضعة زبائن/منتجات إن لم توجد.
//
// الاستخدام: npm run db:seed
import "dotenv/config";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import fs from "node:fs";
import { stores, users, customers, products } from "../db/schema";

const DB_PATH = process.env.DB_PATH ?? path.join(process.cwd(), "data", "app.sqlite");
const MIGRATIONS = path.join(process.cwd(), "drizzle", "migrations");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
const db = drizzle(sqlite);

if (fs.existsSync(MIGRATIONS)) {
  migrate(db, { migrationsFolder: MIGRATIONS });
}

// تحقق إن كان النظام مُهيّأ
const existing = db.select().from(stores).limit(1).all();
if (existing.length > 0) {
  console.log("ℹ النظام مُهيّأ بالفعل — لا حاجة للـ seed.");
  sqlite.close();
  process.exit(0);
}

console.log("→ إنشاء محل تجريبي + مالك...");
const storeId = db
  .insert(stores)
  .values({
    uuid: randomUUID(),
    name: "YasCode Supérette (Demo)",
    ccp: "0021002401",
    ccpKey: "74",
    address: "Alger Centre",
    phone: "021000000",
  })
  .returning({ id: stores.id })
  .get().id;

const passwordHash = bcrypt.hashSync("admin123", 12);
db.insert(users)
  .values({
    uuid: randomUUID(),
    storeId,
    username: "admin",
    passwordHash,
    fullName: "YasCode Admin",
    role: "owner",
    permissions: JSON.stringify(["*"]),
    isActive: true,
  })
  .run();

// زبائن تجريبيون
const sampleCustomers = [
  { firstName: "Ahmed", lastName: "Ben Ali", ccp: "0005848194", ccpKey: "14", phone: "0551234567", address: "Bab Ezzouar" },
  { firstName: "Fatima", lastName: "Zohra", ccp: "0005848195", ccpKey: "20", phone: "0661234567", address: "Hydra" },
];
for (const c of sampleCustomers) {
  db.insert(customers)
    .values({
      uuid: randomUUID(),
      storeId,
      firstName: c.firstName,
      lastName: c.lastName,
      ccp: c.ccp,
      ccpKey: c.ccpKey,
      ccpNormalized: c.ccp.replace(/^0+/, ""),
      phone: c.phone,
      address: c.address,
      isActive: true,
    })
    .run();
}

// منتجات تجريبية
const sampleProducts = [
  { name: "Refrigerator LG 12ft", category: "Refrigerators", costPrice: 80000, suggestedPrice: 110000, serialNumber: "SN-001" },
  { name: "Samsung TV 55", category: "TVs", costPrice: 65000, suggestedPrice: 90000, serialNumber: "SN-002" },
];
for (const p of sampleProducts) {
  db.insert(products)
    .values({
      uuid: randomUUID(),
      storeId,
      name: p.name,
      category: p.category,
      costPrice: p.costPrice,
      suggestedPrice: p.suggestedPrice,
      serialNumber: p.serialNumber,
      isActive: true,
    })
    .run();
}

console.log("✓ seed مكتمل. تسجيل الدخول: admin / admin123");
sqlite.close();
