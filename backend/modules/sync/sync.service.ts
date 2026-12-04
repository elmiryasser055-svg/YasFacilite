
import { dialog, app } from "electron";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import * as schema from "../../../db/schema";
import { getDeviceId } from "../../lib/deviceId";
import { logger } from "../../lib/logger";
import {
  BusinessRuleError,
  NotFoundError,
} from "../../middleware/errors";
import type { Session } from "../../lib/auth";
import {
  applySnapshot,
  buildSnapshot,
  countSnapshotRows,
  decodeSyncFile,
  defaultSyncFileName,
  encodeSyncFile,
  SyncFileError,
  type ImportSummary,
  type SyncSnapshot,
} from "./syncCore";
import type {
  SyncExportInput,
  SyncFileInput,
} from "./sync.schema";

// ============================================================
// Settings helpers (app_settings — key/value)
// ============================================================

const SETTING_LAST_EXPORT = "sync.last_export_at";
const SETTING_LAST_IMPORT = "sync.last_import_at";
const SETTING_LAST_IMPORT_SUMMARY = "sync.last_import_summary";

function getSetting(key: string): string | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, key))
    .all()[0];
  return row?.value ?? null;
}

function setSetting(key: string, value: string): void {
  const db = getDb();
  db.insert(schema.appSettings)
    .values({ key, value, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: { value, updatedAt: new Date().toISOString() },
    })
    .run();
}

// ============================================================
// الهوية المحلية: المحل + الجهاز
// ============================================================

export interface LocalIdentity {
  store: typeof schema.stores.$inferSelect;
  device: typeof schema.devices.$inferSelect;
}

// يرجع المحل والجهاز المحلي. v1.0: صف محل واحد — الجهاز يُطابق ببصمة
// machine-id، وإن لم يوجد صف يُنشأ تلقائيًا.
export function getLocalIdentity(): LocalIdentity {
  const db = getDb();
  const store = db.select().from(schema.stores).limit(1).all()[0];
  if (!store) {
    throw new BusinessRuleError(
      "أكمل الإعداد الأولي أولاً — لا يوجد محل مسجّل على هذا الجهاز.",
    );
  }
  const hash = getDeviceId();
  const all = db.select().from(schema.devices).all();
  const local =
    all.find((d) => d.isActive && d.machineIdHash === hash) ??
    all.find((d) => d.machineIdHash === hash) ??
    all.find((d) => d.isActive) ??
    all[0];
  if (local) return { store, device: local };

  const name = (os.hostname() || "جهاز هذا الكمبيوتر").slice(0, 60);
  const uuid = randomUUID();
  db.insert(schema.devices)
    .values({
      uuid,
      storeId: store.id,
      name,
      machineIdHash: hash,
      isActive: true,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    })
    .run();
  const created = db
    .select()
    .from(schema.devices)
    .where(eq(schema.devices.uuid, uuid))
    .all()[0];
  if (!created) throw new Error("فشل إنشاء صف الجهاز المحلي.");
  logger.info(`[sync] أُنشئ صف الجهاز المحلي: ${name} (${uuid.slice(0, 8)}…)`);
  return { store, device: created };
}

// ============================================================
// سجل التدقيق
// ============================================================

function insertAudit(
  session: Session | null,
  action: string,
  details: Record<string, unknown>,
): void {
  try {
    const db = getDb();
    const store = db.select().from(schema.stores).limit(1).all()[0];
    if (!store) return;
    db.insert(schema.auditLog)
      .values({
        storeId: store.id,
        userId: session?.userId ?? null,
        action,
        entityType: "sync",
        details: JSON.stringify(details),
      })
      .run();
  } catch (err) {
    logger.error("[sync] فشل كتابة audit_log", err);
  }
}

// ============================================================
// حالة المزامنة (للواجهة)
// ============================================================

export interface SyncStatusResult {
  device: { uuid: string; name: string };
  store: { name: string; ccp: string };
  appVersion: string;
  counts: {
    categories: number;
    products: number;
    customers: number;
    contracts: number;
    contract_items: number;
    installments: number;
    payments: number;
  };
  lastExportAt: string | null;
  lastImportAt: string | null;
  lastImportSummary: {
    at: string;
    fileName: string;
    inserted: Record<string, number>;
    updated: Record<string, number>;
    keptLocalStatus: number;
    errorCount: number;
  } | null;
}

function parseImportSummary(
  json: string | null,
): SyncStatusResult["lastImportSummary"] {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getSyncStatus(): SyncStatusResult {
  const db = getDb();
  const { store, device } = getLocalIdentity();
  return {
    device: { uuid: device.uuid, name: device.name },
    store: { name: store.name, ccp: store.ccp },
    appVersion: app.getVersion(),
    counts: {
      categories: db.select().from(schema.categories).all().length,
      products: db.select().from(schema.products).all().length,
      customers: db.select().from(schema.customers).all().length,
      contracts: db.select().from(schema.contracts).all().length,
      contract_items: db.select().from(schema.contractItems).all().length,
      installments: db.select().from(schema.installments).all().length,
      payments: db.select().from(schema.payments).all().length,
    },
    lastExportAt: getSetting(SETTING_LAST_EXPORT),
    lastImportAt: getSetting(SETTING_LAST_IMPORT),
    lastImportSummary: parseImportSummary(
      getSetting(SETTING_LAST_IMPORT_SUMMARY),
    ),
  };
}

// ============================================================
// التصدير
// ============================================================

export interface SyncExportResult {
  canceled: boolean;
  filePath?: string;
  fileName?: string;
  totalRows?: number;
  tableCounts?: Record<string, number>;
  exportedAt?: string;
}

export async function exportSyncFile(
  input: SyncExportInput,
  session: Session,
): Promise<SyncExportResult> {
  const db = getDb();
  const { store, device } = getLocalIdentity();
  const snapshot = buildSnapshot(db, {
    device: { id: device.id, uuid: device.uuid, name: device.name },
    store,
    appVersion: app.getVersion(),
  });
  const password = input.password?.trim() || undefined;
  const fileText = encodeSyncFile(snapshot, password);

  const defaultName = defaultSyncFileName(
    store.name,
    new Date(snapshot.header.exportedAt),
  );
  const result = await dialog.showSaveDialog({
    title: "حفظ ملف مزامنة البيانات",
    defaultPath: defaultName,
    filters: [
      { name: "YasFacilite Sync", extensions: ["yasx"] },
      { name: "كل الملفات", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }
  fs.writeFileSync(result.filePath, fileText, "utf-8");

  setSetting(SETTING_LAST_EXPORT, snapshot.header.exportedAt);
  insertAudit(session, "sync.export", {
    fileName: path.basename(result.filePath),
    totalRows: countSnapshotRows(snapshot),
    encrypted: !!password,
  });
  logger.info(
    `[sync] تصدير ملف المزامنة: ${result.filePath} (${countSnapshotRows(snapshot)} صف)`,
  );

  return {
    canceled: false,
    filePath: result.filePath,
    fileName: path.basename(result.filePath),
    totalRows: countSnapshotRows(snapshot),
    tableCounts: snapshot.header.tableCounts,
    exportedAt: snapshot.header.exportedAt,
  };
}

// ============================================================
// حوار اختيار الملف (مشترك بين الفحص والاستيراد)
// ============================================================

async function pickSyncFile(
  explicitPath?: string,
): Promise<{ canceled: true } | { canceled: false; filePath: string }> {
  if (explicitPath) {
    if (!fs.existsSync(explicitPath)) {
      throw new NotFoundError("الملف غير موجود: " + explicitPath);
    }
    return { canceled: false, filePath: explicitPath };
  }
  const result = await dialog.showOpenDialog({
    title: "اختيار ملف مزامنة",
    properties: ["openFile"],
    filters: [
      { name: "YasFacilite Sync", extensions: ["yasx"] },
      { name: "كل الملفات", extensions: ["*"] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }
  return { canceled: false, filePath: result.filePaths[0] };
}

function readAndDecode(
  filePath: string,
  password?: string,
): { snapshot: SyncSnapshot; encrypted: boolean; sizeBytes: number } {
  const text = fs.readFileSync(filePath, "utf-8");
  let encrypted = false;
  try {
    encrypted = JSON.parse(text)?.encrypted === true;
  } catch {
    /* decodeSyncFile سيُنتج الخطأ المناسب */
  }
  try {
    return {
      snapshot: decodeSyncFile(text, password),
      encrypted,
      sizeBytes: Buffer.byteLength(text, "utf-8"),
    };
  } catch (err) {
    if (err instanceof SyncFileError) {
      // نحوّل إلى BusinessRuleError لتظهر الرسالة العربية في الواجهة
      throw new BusinessRuleError(err.message);
    }
    throw err;
  }
}

// ============================================================
// فحص الملف قبل الاستيراد (بدون تطبيق)
// ============================================================

export interface SyncInspectFile {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  encrypted: boolean;
  storeName: string;
  storeCcp: string;
  exporterName: string;
  exportedAt: string;
  appVersion: string;
  totalRows: number;
  tableCounts: Record<string, number>;
  storeMatches: boolean; // الملف من نفس المحل المسجّل محليًا؟
  passwordError: boolean; // الفشل سببه كلمة المرور
}

export interface SyncInspectResult {
  canceled: boolean;
  file?: SyncInspectFile;
}

export async function inspectSyncFile(
  input: SyncFileInput,
): Promise<SyncInspectResult> {
  const picked = await pickSyncFile(input.filePath);
  if (picked.canceled) return { canceled: true };
  try {
    const { snapshot, encrypted, sizeBytes } = readAndDecode(
      picked.filePath,
      input.password?.trim() || undefined,
    );
    const localStore = getDb().select().from(schema.stores).limit(1).all()[0];
    return {
      canceled: false,
      file: {
        filePath: picked.filePath,
        fileName: path.basename(picked.filePath),
        sizeBytes,
        encrypted,
        storeName: snapshot.header.store.name,
        storeCcp: snapshot.header.store.ccp,
        exporterName: snapshot.header.exporter.name,
        exportedAt: snapshot.header.exportedAt,
        appVersion: snapshot.header.appVersion,
        totalRows: countSnapshotRows(snapshot),
        tableCounts: snapshot.header.tableCounts,
        storeMatches: localStore
          ? localStore.uuid === snapshot.header.store.uuid
          : false,
        passwordError: false,
      },
    };
  } catch (err) {
    if (err instanceof SyncFileError && err.code === "BAD_PASSWORD") {
      // لا نرمي — نعيد فحصًا فاشلًا ليعرض الحقل خطأ كلمة المرور
      return {
        canceled: false,
        file: {
          filePath: picked.filePath,
          fileName: path.basename(picked.filePath),
          sizeBytes: 0,
          encrypted: true,
          storeName: "؟",
          storeCcp: "؟",
          exporterName: "؟",
          exportedAt: "؟",
          appVersion: "؟",
          totalRows: 0,
          tableCounts: {},
          storeMatches: false,
          passwordError: true,
        },
      };
    }
    throw err;
  }
}

// ============================================================
// الاستيراد والدمج
// ============================================================

export interface SyncImportResult {
  canceled: boolean;
  fileName?: string;
  summary?: ImportSummary;
}

export async function importSyncFile(
  input: SyncFileInput,
  session: Session,
): Promise<SyncImportResult> {
  const picked = await pickSyncFile(input.filePath);
  if (picked.canceled) return { canceled: true };

  const { snapshot } = readAndDecode(
    picked.filePath,
    input.password?.trim() || undefined,
  );
  const { device } = getLocalIdentity();

  const summary = applySnapshot(getDb(), snapshot, device.uuid);

  const now = new Date().toISOString();
  const fileName = path.basename(picked.filePath);
  setSetting(SETTING_LAST_IMPORT, now);
  setSetting(
    SETTING_LAST_IMPORT_SUMMARY,
    JSON.stringify({
      at: now,
      fileName,
      inserted: summary.inserted,
      updated: summary.updated,
      keptLocalStatus: summary.keptLocalStatus,
      errorCount: summary.errorCount,
    }),
  );
  insertAudit(session, "sync.import", {
    fileName,
    exportedAt: snapshot.header.exportedAt,
    exporterName: snapshot.header.exporter.name,
    totalRows: summary.totalRows,
    inserted: summary.inserted,
    updated: summary.updated,
    skippedOlder: summary.skippedOlder,
    skippedSelf: summary.skippedSelf,
    keptLocalStatus: summary.keptLocalStatus,
    errorCount: summary.errorCount,
    storeRealigned: summary.storeRealigned,
  });
  logger.info(
    `[sync] استيراد ${fileName}: +${Object.values(summary.inserted).reduce((a, b) => a + b, 0)} جديد، ~${Object.values(summary.updated).reduce((a, b) => a + b, 0)} محدّث، ${summary.errorCount} تعارض`,
  );

  return { canceled: false, fileName, summary };
}