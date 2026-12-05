import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import { getEnv } from "./env";
import * as schema from "../../db/schema";
import { logger } from "./logger";

let sqlite: Database.Database | null = null;
let db: BetterSQLite3Database<typeof schema> | null = null;

// 🔧 مجلد migrations من آخر استدعاء ناجح لـ initDatabase (الإقلاع عادة) —
// تستخدمه reopenDatabase() لإعادة الفتح بنفس المسار الصحيح.
let migrationsFolderPath: string | undefined;

const MAX_BACKUPS = 5;

function hasPendingMigrations(
  conn: Database.Database,
  migrationsFolder: string
): boolean {
  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  if (!fs.existsSync(journalPath)) return true;
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf-8"));
  const total = journal.entries?.length ?? 0;
  const hasTable = conn
    .prepare(
      `SELECT 1 FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'`
    )
    .get();
  if (!hasTable) return total > 0;
  const { c } = conn
    .prepare(`SELECT COUNT(*) AS c FROM __drizzle_migrations`)
    .get() as { c: number };
  return total > c;
}

function backupBeforeMigration(
  conn: Database.Database,
  dbPath: string
) {
  conn.pragma("wal_checkpoint(TRUNCATE)");
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const bakPath = `${dbPath}.bak-${ts}`;
  fs.copyFileSync(dbPath, bakPath);
  logger.info(`نسخة احتياطية قبل التحديثات: ${bakPath}`);
  pruneOldBackups(dbPath);
}

function pruneOldBackups(dbPath: string, keep: number = MAX_BACKUPS) {
  const dir = path.dirname(dbPath);
  const prefix = path.basename(dbPath) + ".bak-";
  try {
    fs.readdirSync(dir)
      .filter((f) => f.startsWith(prefix))
      .sort()
      .slice(0, -keep)
      .forEach((f) => fs.rmSync(path.join(dir, f), { force: true }));
  } catch (err) {
    logger.error("تعذّر حذف النسخ القديمة", err);
  }
}

// ============================================================
// فهارس الأداء — تُنشأ بشكل idempotent بعد الـ migrations
// ============================================================
// شاشة الاقتطاعات (debits:getMonthly) تُفلتر بـ store_id + due_month +
// due_year (استعلام الصفوف + استعلام COUNT) وترتّب بالاسم/المرجع،
// وتصدير ETAT BALAYAGE يفعل الشيء نفسه. الفهارس الموجودة في schema.ts
// لا تغطي هذا المفتاح:
//   - installments_store_jour_month_idx يبدأ بـ jour_prel فيتعطل عندما
//     لا يوجد فلتر يوم (الشاشة تعرض كل أيام الشهر).
//   - installments_store_status_idx يغطي store+status فقط.
// النتيجة قبل الفهرس: مسح كامل لجدول installments مرتين عند كل دخول
// للشاشة + فرز — يتباطأ بشكل ملحوظ مع نمو العقود (12+ قسط لكل بند
// سنويًا)، ولا سيما أن better-sqlite3 متزامن فيحجب المعالجة حتى
// ينتهي الاستعلام (بطء ظاهر عند فتح شاشة الاقتطاعات).
// CREATE INDEX IF NOT EXISTS: آمن على القواعد القديمة والجديدة، يعمل
// حتى لو تعذّر تطبيق migrations، ولا يكرر الفهرس إن وُجد مسبقًا.
const PERFORMANCE_INDEXES: ReadonlyArray<{ name: string; sql: string }> = [
  {
    name: "installments_store_month_year_idx",
    // فلتر شاشة الاقتطاعات (الصفوف + العدّ) — يشمل فلتر الحالة
    sql: `CREATE INDEX IF NOT EXISTS installments_store_month_year_idx
            ON installments (store_id, due_month, due_year, status)`,
  },
  {
    name: "installments_store_month_name_idx",
    // ترتيب القائمة وملف BALAYAGE (الاسم ثم المرجع) دون فرز إضافي
    sql: `CREATE INDEX IF NOT EXISTS installments_store_month_name_idx
            ON installments (store_id, due_month, due_year,
                             customer_name_snapshot, reference)`,
  },
];

function ensurePerformanceIndexes(conn: Database.Database): void {
  try {
    const names = PERFORMANCE_INDEXES.map((i) => i.name);
    const placeholders = names.map(() => "?").join(", ");
    const before = (
      conn
        .prepare(
          `SELECT COUNT(*) AS c FROM sqlite_master
             WHERE type = 'index' AND name IN (${placeholders})`
        )
        .get(...names) as { c: number }
    ).c;
    if (before >= names.length) return; // موجودة مسبقًا — لا شيء
    for (const idx of PERFORMANCE_INDEXES) {
      conn.exec(idx.sql);
    }
    logger.info(
      `[db] أُنشئت ${names.length - before} فهرس أداء على installments — تسريع شاشة الاقتطاعات وتصدير BALAYAGE`
    );
  } catch (err) {
    // الفهارس تحسين لا شرط تشغيل — لا نُوقف الإقلاع عند الفشل
    logger.warn("[db] تعذّر إنشاء فهارس الأداء — نكمل بدونها", err);
  }
}

export function initDatabase(migrationsFolder?: string) {
  if (db) return db;
  // 🔧 تذكّر مجلد الإقلاع — أي استدعاء لاحق بدون وسيط (مثل reopenDatabase)
  // يستخدم نفس المجلد بدل المسار الافتراضي غير الصحيح في البناء النهائي.
  if (migrationsFolder) {
    migrationsFolderPath = migrationsFolder;
  }
  const { DB_PATH } = getEnv();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const existedBefore = fs.existsSync(DB_PATH);

  sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  db = drizzle(sqlite, { schema });

  const folder =
    migrationsFolderPath ?? path.join(__dirname, "../../drizzle/migrations");

  try {
    if (existedBefore && hasPendingMigrations(sqlite, folder)) {
      backupBeforeMigration(sqlite, DB_PATH);
    }
    migrate(db, { migrationsFolder: folder });
    logger.info(`تم تطبيق الـ migrations: ${folder}`);
  } catch (err) {
    logger.error("فشل migrations — التطبيق سيتوقف.", err);
    logger.error(
      "إذا كان السبب جدول موجود مسبقًا (مثل app_settings)، احذف ملف app.sqlite " +
      "من مجلد userData وأعد تشغيل التطبيق."
    );
    throw err;
  }

  // 🔧 فهارس الأداء (idempotent) — شاشة الاقتطاعات وغيرها
  ensurePerformanceIndexes(sqlite);
  // PRAGMA optimize: يجمع إحصائيات ANALYZE فقط حيث تفيد، بتكلفة زهيدة —
  // يساعد مُخطِّط SQLite على اختيار الفهارس الجديدة فعلًا.
  try {
    sqlite.pragma("optimize");
  } catch {
    /* غير حرج */
  }

  return db;
}

// 🔧 إعادة فتح القاعدة بعد closeDatabase() — بنفس مجلد migrations الذي
// استُخدم عند الإقلاع (يُستخدم بعد استعادة نسخة احتياطية).
// إن كانت النسخة المستعادة من schema أقدم، تُطبَّق التحديثات الناقصة
// تلقائيًا هنا تمامًا كما تُطبَّق عند الإقلاع.
export function reopenDatabase() {
  return initDatabase(migrationsFolderPath);
}

export function getDb() {
  if (!db)
    throw new Error(
      "Database not initialized — call initDatabase() in main.ts"
    );
  return db;
}

export function closeDatabase() {
  try {
    sqlite?.close();
  } catch {
    /* مغلق مسبقاً */
  }
  sqlite = null;
  db = null;
}

export function resetDbForTests() {
  closeDatabase();
}
