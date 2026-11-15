// scripts/migrate.ts
// YasFacilite — تشغيل Drizzle migrations على قاعدة البيانات المحلية.
// يستعمل في dev للتأكد من تحديث الـ schema قبل تشغيل التطبيق.
//
// الاستخدام: npm run db:migrate
import "dotenv/config";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import fs from "node:fs";

const DB_PATH = process.env.DB_PATH ?? path.join(process.cwd(), "data", "app.sqlite");
const MIGRATIONS = path.join(process.cwd(), "drizzle", "migrations");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
if (!fs.existsSync(MIGRATIONS)) {
  console.error("✗ مجلد migrations غير موجود:", MIGRATIONS);
  console.error("  شغّل أولاً: npm run db:generate");
  process.exit(1);
}

console.log("→ فتح قاعدة البيانات:", DB_PATH);
const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
const db = drizzle(sqlite);

console.log("→ تطبيق migrations من:", MIGRATIONS);
migrate(db, { migrationsFolder: MIGRATIONS });
console.log("✓ migrations مطبّقة بنجاح");
sqlite.close();
