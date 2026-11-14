// scripts/cleanup-change-log.ts
// YasFacilite — تنظيف سجل change_log القديم في v1.0 (audit trail تفصيلي).
// يحذف entries المُزامنة (synced_at IS NOT NULL) الأقدم من --days (افتراضيًا 90 يومًا).
//
// الاستخدام: npm run clean:change-log [-- --days=90]
import "dotenv/config";
import Database from "better-sqlite3";
import path from "node:path";

const DB_PATH = process.env.DB_PATH ?? path.join(process.cwd(), "data", "app.sqlite");
const daysArg = process.argv.find((a) => a.startsWith("--days="));
const DAYS = daysArg ? parseInt(daysArg.split("=")[1], 10) : 90;

const sqlite = new Database(DB_PATH);
const result = sqlite.prepare(
  `DELETE FROM change_log
   WHERE synced_at IS NOT NULL
     AND datetime(synced_at) < datetime('now', '-${DAYS} days')`
).run();

console.log(`✓ حُذف ${result.changes} entry من change_log أقدم من ${DAYS} يومًا (مُزامنة).`);
sqlite.close();
