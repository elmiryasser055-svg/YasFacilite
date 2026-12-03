"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initDatabase = initDatabase;
exports.getDb = getDb;
exports.closeDatabase = closeDatabase;
exports.resetDbForTests = resetDbForTests;
// backend/lib/db.ts
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const better_sqlite3_2 = require("drizzle-orm/better-sqlite3");
const migrator_1 = require("drizzle-orm/better-sqlite3/migrator");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const env_1 = require("./env");
const schema = __importStar(require("../../db/schema"));
const logger_1 = require("./logger");
let sqlite = null;
let db = null;
const MAX_BACKUPS = 5;
function hasPendingMigrations(conn, migrationsFolder) {
    const journalPath = node_path_1.default.join(migrationsFolder, "meta", "_journal.json");
    if (!node_fs_1.default.existsSync(journalPath))
        return true;
    const journal = JSON.parse(node_fs_1.default.readFileSync(journalPath, "utf-8"));
    const total = journal.entries?.length ?? 0;
    const hasTable = conn
        .prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'`)
        .get();
    if (!hasTable)
        return total > 0;
    const { c } = conn
        .prepare(`SELECT COUNT(*) AS c FROM __drizzle_migrations`)
        .get();
    return total > c;
}
function backupBeforeMigration(conn, dbPath) {
    conn.pragma("wal_checkpoint(TRUNCATE)");
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const bakPath = `${dbPath}.bak-${ts}`;
    node_fs_1.default.copyFileSync(dbPath, bakPath);
    logger_1.logger.info(`نسخة احتياطية قبل التحديثات: ${bakPath}`);
    pruneOldBackups(dbPath);
}
function pruneOldBackups(dbPath, keep = MAX_BACKUPS) {
    const dir = node_path_1.default.dirname(dbPath);
    const prefix = node_path_1.default.basename(dbPath) + ".bak-";
    try {
        node_fs_1.default.readdirSync(dir)
            .filter((f) => f.startsWith(prefix))
            .sort()
            .slice(0, -keep)
            .forEach((f) => node_fs_1.default.rmSync(node_path_1.default.join(dir, f), { force: true }));
    }
    catch (err) {
        logger_1.logger.error("تعذّر حذف النسخ القديمة", err);
    }
}
function initDatabase(migrationsFolder) {
    if (db)
        return db;
    const { DB_PATH } = (0, env_1.getEnv)();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(DB_PATH), { recursive: true });
    const existedBefore = node_fs_1.default.existsSync(DB_PATH);
    sqlite = new better_sqlite3_1.default(DB_PATH);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    db = (0, better_sqlite3_2.drizzle)(sqlite, { schema });
    const folder = migrationsFolder ?? node_path_1.default.join(__dirname, "../../drizzle/migrations");
    try {
        if (existedBefore && hasPendingMigrations(sqlite, folder)) {
            backupBeforeMigration(sqlite, DB_PATH);
        }
        (0, migrator_1.migrate)(db, { migrationsFolder: folder });
        logger_1.logger.info(`تم تطبيق الـ migrations: ${folder}`);
    }
    catch (err) {
        logger_1.logger.error("فشل migrations — التطبيق سيتوقف.", err);
        logger_1.logger.error("إذا كان السبب جدول موجود مسبقًا (مثل app_settings)، احذف ملف app.sqlite " +
            "من مجلد userData وأعد تشغيل التطبيق.");
        throw err;
    }
    return db;
}
function getDb() {
    if (!db)
        throw new Error("Database not initialized — call initDatabase() in main.ts");
    return db;
}
function closeDatabase() {
    try {
        sqlite?.close();
    }
    catch {
        /* مغلق مسبقاً */
    }
    sqlite = null;
    db = null;
}
function resetDbForTests() {
    closeDatabase();
}
