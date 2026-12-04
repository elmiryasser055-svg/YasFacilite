
import crypto from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../../../db/schema";

type Db = BetterSQLite3Database<typeof schema>;

// ============================================================
// ثوابت وأخطاء
// ============================================================

export const SYNC_MAGIC = "YASFACILITE-SYNC";
export const SYNC_FORMAT_VERSION = 1;
export const SYNC_FILE_EXTENSION = ".yasx";
const MAX_FILE_BYTES = 200 * 1024 * 1024; // حداً عمليًا للملف المستورد
const MAX_REPORTED_ERRORS = 20;

export type SyncFileErrorCode =
  | "MALFORMED"
  | "BAD_MAGIC"
  | "VERSION"
  | "BAD_PASSWORD"
  | "PASSWORD_REQUIRED"
  | "TOO_LARGE";

export class SyncFileError extends Error {
  code: SyncFileErrorCode;
  constructor(code: SyncFileErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

// ============================================================
// أنواع الملف
// ============================================================

export interface SyncDeviceRef {
  id: number; // id كما هو في قاعدة الجهاز المصدّر
  uuid: string;
  name: string;
}

export interface SyncStoreRef {
  uuid: string;
  name: string;
  ccp: string;
  ccpKey: string;
  address: string | null;
  phone: string | null;
  updatedAt?: string;
}

export interface SyncSnapshotHeader {
  exportedAt: string; // ISO
  store: SyncStoreRef;
  exporter: SyncDeviceRef;
  // كل الأجهزة المعروفة لدى المصدّر — لحل منشأ كل صف (deviceId → uuid)
  deviceMap: SyncDeviceRef[];
  appVersion: string;
  tableCounts: Record<string, number>;
}

export interface SyncSnapshotRows {
  categories: (typeof schema.categories.$inferSelect)[];
  products: (typeof schema.products.$inferSelect)[];
  customers: (typeof schema.customers.$inferSelect)[];
  contracts: (typeof schema.contracts.$inferSelect)[];
  contract_items: (typeof schema.contractItems.$inferSelect)[];
  installments: (typeof schema.installments.$inferSelect)[];
  payments: (typeof schema.payments.$inferSelect)[];
}

export interface SyncSnapshot {
  header: SyncSnapshotHeader;
  rows: SyncSnapshotRows;
}

export interface SyncEnvelope {
  magic: typeof SYNC_MAGIC;
  formatVersion: number;
  encrypted: boolean;
  compressed: true;
  kdf?: "scrypt";
  salt?: string;
  iv?: string;
  tag?: string;
  payload: string; // base64
}

export interface ImportSummary {
  header: SyncSnapshotHeader;
  totalRows: number;
  inserted: Record<string, number>;
  updated: Record<string, number>;
  skippedOlder: number;
  skippedSelf: number;
  keptLocalStatus: number;
  errors: { table: string; uuid: string; message: string }[];
  errorCount: number;
  storeRealigned: boolean;
  peerDevicesRegistered: number;
}

// ============================================================
// أدوات زمنية ومقارنة LWW
// ============================================================

// Timestamps في القاعدة تأتي بجيلين: "YYYY-MM-DD HH:MM:SS" من CURRENT_TIMESTAMP
// (UTC) أو ISO كامل من toISOString(). نحوّل الاثنين إلى epoch للتقارن الآمن.
export function parseTs(s: string | null | undefined): number {
  if (!s) return 0;
  let t = String(s).trim().replace(" ", "T");
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(t)) t += "Z"; // CURRENT_TIMESTAMP = UTC
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? 0 : ms;
}

function nowIso(): string {
  return new Date().toISOString();
}

// يقرر إن كان الحالة الواردة (a) تفوز على المحلية (b).
// حتمية بالكامل: نفس المدخلات على الجهازين → نفس القرار → تقارب.
export function compareRowState(
  a: { updatedAt: string | null; version: number | null },
  b: { updatedAt: string | null; version: number | null },
  aOriginUuid: string | null,
  bOriginUuid: string | null,
): 1 | 0 | -1 {
  const ta = parseTs(a.updatedAt);
  const tb = parseTs(b.updatedAt);
  if (ta !== tb) return ta > tb ? 1 : -1;
  const va = a.version ?? 1;
  const vb = b.version ?? 1;
  if (va !== vb) return va > vb ? 1 : -1;
  const oa = aOriginUuid ?? "";
  const ob = bOriginUuid ?? "";
  if (oa === ob) return 0;
  return oa > ob ? 1 : -1;
}

// حماية الأقساط: لا رجوع من حالة "محسومة" إلى pending عبر المزامنة.
// الانتقال بين حالتين محسومتين (مثل deducted → rejected بعد تصحيح بنكي)
// يمر طبيعيًا لأنه تحديث حقيقي من مصدر RETOUR.
export function installmentStatusBlocked(
  localStatus: string,
  incomingStatus: string,
): boolean {
  return localStatus !== "pending" && incomingStatus === "pending";
}

// ============================================================
// التشفير والترميز
// ============================================================

const KDF_OPTS = { N: 16384, r: 8, p: 1 };

function deriveKey(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, 32, KDF_OPTS);
}

export function encodeSyncFile(
  snapshot: SyncSnapshot,
  password?: string,
): string {
  const json = JSON.stringify(snapshot);
  const compressed = gzipSync(Buffer.from(json, "utf8"));
  if (!password) {
    const envelope: SyncEnvelope = {
      magic: SYNC_MAGIC,
      formatVersion: SYNC_FORMAT_VERSION,
      encrypted: false,
      compressed: true,
      payload: compressed.toString("base64"),
    };
    return JSON.stringify(envelope);
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(password, salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope: SyncEnvelope = {
    magic: SYNC_MAGIC,
    formatVersion: SYNC_FORMAT_VERSION,
    encrypted: true,
    compressed: true,
    kdf: "scrypt",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    payload: ct.toString("base64"),
  };
  return JSON.stringify(envelope);
}

export function decodeSyncFile(text: string, password?: string): SyncSnapshot {
  if (text.length > MAX_FILE_BYTES) {
    throw new SyncFileError("TOO_LARGE", "الملف أكبر من الحد المسموح.");
  }
  let envelope: SyncEnvelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    throw new SyncFileError("MALFORMED", "الملف ليس ملف مزامنة صالحًا.");
  }
  if (!envelope || envelope.magic !== SYNC_MAGIC) {
    throw new SyncFileError("BAD_MAGIC", "هذا الملف ليس ملف مزامنة YasFacilite.");
  }
  if (envelope.formatVersion > SYNC_FORMAT_VERSION) {
    throw new SyncFileError(
      "VERSION",
      "الملف أُنتج بإصدار أحدث من التطبيق — حدّث YasFacilite على هذا الجهاز.",
    );
  }
  let compressed: Buffer;
  if (envelope.encrypted) {
    if (!envelope.salt || !envelope.iv || !envelope.tag) {
      throw new SyncFileError("MALFORMED", "بنية الملف المشفّر ناقصة.");
    }
    if (!password) {
      throw new SyncFileError(
        "PASSWORD_REQUIRED",
        "الملف محمي بكلمة مرور — أدخلها ثم أعد المحاولة.",
      );
    }
    try {
      const key = deriveKey(password, Buffer.from(envelope.salt, "base64"));
      const decipher = crypto.createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(envelope.iv, "base64"),
      );
      decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
      const ct = Buffer.from(envelope.payload, "base64");
      compressed = Buffer.concat([decipher.update(ct), decipher.final()]);
    } catch {
      throw new SyncFileError(
        "BAD_PASSWORD",
        "كلمة المرور غير صحيحة أو الملف تالف.",
      );
    }
  } else {
    compressed = Buffer.from(envelope.payload, "base64");
  }
  let snapshot: SyncSnapshot;
  try {
    snapshot = JSON.parse(gunzipSync(compressed).toString("utf8"));
  } catch {
    throw new SyncFileError("MALFORMED", "محتوى الملف غير مقروء (تالف).");
  }
  if (!snapshot?.header?.store?.uuid || !snapshot?.rows) {
    throw new SyncFileError("MALFORMED", "بنية الملف ناقصة (ترويسة أو صفوف).");
  }
  if (!Array.isArray(snapshot.header.deviceMap)) {
    throw new SyncFileError("MALFORMED", "خريطة الأجهزة مفقودة من الملف.");
  }
  return snapshot;
}

// ============================================================
// بناء اللقطة (التصدير)
// ============================================================

export interface ExportContext {
  device: { id: number; uuid: string; name: string };
  store: (typeof schema.stores.$inferSelect) | null;
  appVersion?: string;
}

export function buildSnapshot(db: Db, ctx: ExportContext): SyncSnapshot {
  if (!ctx.store) {
    throw new SyncFileError(
      "MALFORMED",
      "لا يوجد محل مُهيّأ — أكمل الإعداد الأولي أولاً.",
    );
  }
  const categories = db.select().from(schema.categories).all();
  const products = db.select().from(schema.products).all();
  const customers = db.select().from(schema.customers).all();
  const contracts = db.select().from(schema.contracts).all();
  const contractItems = db.select().from(schema.contractItems).all();
  const installments = db.select().from(schema.installments).all();
  const payments = db.select().from(schema.payments).all();
  const deviceRows = db.select().from(schema.devices).all();

  const header: SyncSnapshotHeader = {
    exportedAt: nowIso(),
    store: {
      uuid: ctx.store.uuid,
      name: ctx.store.name,
      ccp: ctx.store.ccp,
      ccpKey: ctx.store.ccpKey,
      address: ctx.store.address,
      phone: ctx.store.phone,
      updatedAt: ctx.store.updatedAt,
    },
    exporter: {
      id: ctx.device.id,
      uuid: ctx.device.uuid,
      name: ctx.device.name,
    },
    // كل الأجهزة المعروفة (المحلية + الأطراف المُتعلَّمة) — لحل منشأ الصفوف لاحقًا
    deviceMap: deviceRows.map((d) => ({
      id: d.id,
      uuid: d.uuid,
      name: d.name,
    })),
    appVersion: ctx.appVersion ?? "1.0.0",
    tableCounts: {
      categories: categories.length,
      products: products.length,
      customers: customers.length,
      contracts: contracts.length,
      contract_items: contractItems.length,
      installments: installments.length,
      payments: payments.length,
    },
  };

  return {
    header,
    rows: {
      categories,
      products,
      customers,
      contracts,
      contract_items: contractItems,
      installments,
      payments,
    },
  };
}

export function countSnapshotRows(snapshot: SyncSnapshot): number {
  const r = snapshot.rows;
  return (
    r.categories.length +
    r.products.length +
    r.customers.length +
    r.contracts.length +
    r.contract_items.length +
    r.installments.length +
    r.payments.length
  );
}

// ============================================================
// تطبيق اللقطة (الاستيراد والدمج)
// ============================================================

const MAX_ERRORS = 20;

interface ApplyCtx {
  tx: Db;
  summary: ImportSummary;
  // خرائط أجهزة محلية: id → uuid (لمنشأ الصفوف المحلية)
  localDeviceUuidById: Map<number, string>;
  localDeviceIdByUuid: Map<string, number>;
  // منشأ الصف الوارد كما حلّها خريطة المصدّر
  headerDeviceUuidById: Map<number, string>;
  localStoreId: number;
  localDeviceUuid: string;
}

function pushError(
  ctx: ApplyCtx,
  table: string,
  uuid: string,
  message: string,
) {
  ctx.summary.errorCount++;
  if (ctx.summary.errors.length < MAX_ERRORS) {
    ctx.summary.errors.push({ table, uuid, message });
  }
}

function bump(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1;
}

function isUniqueViolation(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? "";
  return code.startsWith("SQLITE_CONSTRAINT");
}

function uniqueViolationMessage(table: string): string {
  switch (table) {
    case "customers":
      return "تعارض إنشاء متوازٍ: زبون بنفس CCP موجود محليًا بمعرّف مختلف — أُبقي المحلي.";
    case "contracts":
      return "تعارض إنشاء متوازٍ: تسلسل عقد بنفس السنة موجود محليًا — يتطلب حجز نطاقات المراجع (مرحلة لاحقة).";
    case "contract_items":
      return "تعارض إنشاء متوازٍ: مرجع بند موجود محليًا برقم مختلف — أُبقي المحلي.";
    case "payments":
      return "تعارض إنشاء متوازٍ: رقم إيصال موجود محليًا — أُبقي المحلي.";
    default:
      return "تعارض قيود فريدة مع صف محلي — أُبقي المحلي.";
  }
}

// خريطة id المصدّر → uuid من الملف
function snapIdToUuid<T extends { id: number; uuid: string }>(
  rows: T[],
): Map<number, string> {
  const m = new Map<number, string>();
  for (const r of rows) m.set(r.id, r.uuid);
  return m;
}

export function applySnapshot(
  db: Db,
  snapshot: SyncSnapshot,
  localDeviceUuid: string,
): ImportSummary {
  const summary: ImportSummary = {
    header: snapshot.header,
    totalRows: countSnapshotRows(snapshot),
    inserted: {},
    updated: {},
    skippedOlder: 0,
    skippedSelf: 0,
    keptLocalStatus: 0,
    errors: [],
    errorCount: 0,
    storeRealigned: false,
    peerDevicesRegistered: 0,
  };

  db.transaction((txRaw) => {
    const tx = txRaw as unknown as Db;
    const rows = snapshot.rows;
    const headerDeviceUuidById = new Map<number, string>(
      snapshot.header.deviceMap.map((d) => [d.id, d.uuid] as const),
    );

    // ---------- 1) ضبط المحل (bootstrap أو alignment) ----------
    const headerStore = snapshot.header.store;
    let localStore = tx.select().from(schema.stores).limit(1).all()[0];
    if (!localStore) {
      tx.insert(schema.stores)
        .values({
          uuid: headerStore.uuid,
          name: headerStore.name,
          ccp: headerStore.ccp,
          ccpKey: headerStore.ccpKey,
          address: headerStore.address,
          phone: headerStore.phone,
          createdAt: nowIso(),
          updatedAt: headerStore.updatedAt ?? snapshot.header.exportedAt,
        })
        .run();
      localStore = tx.select().from(schema.stores).limit(1).all()[0];
    } else {
      const localTs = parseTs(localStore.updatedAt);
      const incomingTs = Math.max(
        parseTs(headerStore.updatedAt),
        parseTs(snapshot.header.exportedAt),
      );
      if (incomingTs >= localTs) {
        const realigned =
          localStore.uuid !== headerStore.uuid ||
          localStore.name !== headerStore.name ||
          localStore.ccp !== headerStore.ccp;
        tx.update(schema.stores)
          .set({
            uuid: headerStore.uuid,
            name: headerStore.name,
            ccp: headerStore.ccp,
            ccpKey: headerStore.ccpKey,
            address: headerStore.address,
            phone: headerStore.phone,
            updatedAt: headerStore.updatedAt ?? snapshot.header.exportedAt,
          })
          .where(eq(schema.stores.id, localStore.id))
          .run();
        if (realigned) summary.storeRealigned = true;
      }
    }
    const localStoreId = localStore.id;

    // ---------- 2) تسجيل أجهزة الطرف الآخر (upsert بـ uuid) ----------
    for (const ref of snapshot.header.deviceMap) {
      if (ref.uuid === localDeviceUuid) continue;
      const existing = tx
        .select()
        .from(schema.devices)
        .where(eq(schema.devices.uuid, ref.uuid))
        .all()[0];
      if (!existing) {
        tx.insert(schema.devices)
          .values({
            uuid: ref.uuid,
            storeId: localStoreId,
            name: ref.name || "جهاز مرتبط",
            machineIdHash: `peer:${ref.uuid.slice(0, 16)}`,
            isActive: true,
            lastSeenAt: snapshot.header.exportedAt,
            createdAt: nowIso(),
          })
          .run();
        summary.peerDevicesRegistered++;
      }
    }

    // ---------- 3) خرائط الأجهزة المحلية ----------
    const localDevices = tx.select().from(schema.devices).all();
    const localDeviceUuidById = new Map<number, string>(
      localDevices.map((d) => [d.id, d.uuid] as const),
    );
    const localDeviceIdByUuid = new Map<string, number>(
      localDevices.map((d) => [d.uuid, d.id] as const),
    );

    const ctx: ApplyCtx = {
      tx,
      summary,
      localDeviceUuidById,
      localDeviceIdByUuid,
      headerDeviceUuidById,
      localStoreId,
      localDeviceUuid,
    };

    const originUuidOf = (deviceId: number | null): string | null => {
      if (deviceId == null) return null;
      return headerDeviceUuidById.get(deviceId) ?? null;
    };
    const originLocalId = (deviceId: number | null): number | null => {
      const uuid = originUuidOf(deviceId);
      if (!uuid) return null;
      return localDeviceIdByUuid.get(uuid) ?? null;
    };

    // منشأ الصف المحلي (id محلي → uuid)
    const localOriginUuidOf = (deviceId: number | null): string | null => {
      if (deviceId == null) return null;
      return localDeviceUuidById.get(deviceId) ?? null;
    };

    // قرار LWW الموحّد + تطبيق التحديث أو العدّ
    function applyUpdateIfNewer(
      table: string,
      incoming: { updatedAt: string | null; version: number | null; deviceId: number | null },
      cur: { updatedAt: string | null; version: number | null; deviceId: number | null },
      doUpdate: () => void,
    ): "updated" | "skipped" {
      const verdict = compareRowState(
        incoming,
        cur,
        originUuidOf(incoming.deviceId),
        localOriginUuidOf(cur.deviceId),
      );
      if (verdict > 0) {
        doUpdate();
        bump(summary.updated, table);
        return "updated";
      }
      summary.skippedOlder++;
      return "skipped";
    }

    function insertRow(table: string, uuid: string, doInsert: () => void) {
      try {
        doInsert();
        bump(summary.inserted, table);
      } catch (err) {
        if (isUniqueViolation(err)) {
          pushError(ctx, table, uuid, uniqueViolationMessage(table));
        } else {
          throw err;
        }
      }
    }

    // حل FK: رقم المصدّر → uuid داخل الملف → صف محلي (خرائط طازجة لكل استدعاء)
    function resolveFk(
      table: string,
      rowUuid: string,
      fkId: number | null,
      snapMap: Map<number, string>,
      fetchLocal: () => Map<string, { id: number }>,
      opts: { required: boolean; label: string },
    ): number | null {
      if (fkId == null) return null;
      const uuid = snapMap.get(fkId);
      if (!uuid) {
        if (opts.required)
          pushError(
            ctx,
            table,
            rowUuid,
            `مرجع ناقص داخل الملف: ${opts.label} (#${fkId}) غير موجود في اللقطة.`,
          );
        return null;
      }
      const localRow = fetchLocal().get(uuid);
      if (!localRow) {
        if (opts.required)
          pushError(
            ctx,
            table,
            rowUuid,
            `السجل المُشار إليه (${opts.label}: ${uuid}) غير موجود محليًا — غالبًا فشل إدراجُه سابقًا.`,
          );
        return null;
      }
      return localRow.id;
    }

    const localCustomersByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.customers)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );
    const localContractsByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.contracts)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );
    const localProductsByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.products)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );
    const localCategoriesByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.categories)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );
    const localItemsByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.contractItems)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );
    const localInstallmentsByUuid = () =>
      new Map(
        tx
          .select()
          .from(schema.installments)
          .all()
          .map((r) => [r.uuid, r as { id: number }] as const),
      );

    const snapCustomers = snapIdToUuid(rows.customers);
    const snapContracts = snapIdToUuid(rows.contracts);
    const snapProducts = snapIdToUuid(rows.products);
    const snapCategories = snapIdToUuid(rows.categories);
    const snapItems = snapIdToUuid(rows.contract_items);
    const snapInstallments = snapIdToUuid(rows.installments);

    // ---------- 4a) categories ----------
    {
      const localByUuid = new Map(
        tx
          .select()
          .from(schema.categories)
          .all()
          .map((r) => [r.uuid, r] as const),
      );
      const seen = new Set<string>();
      for (const incoming of rows.categories) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("categories", incoming.uuid, () =>
            tx
              .insert(schema.categories)
              .values({
                ...rest,
                storeId: localStoreId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("categories", incoming, cur, () =>
          tx
            .update(schema.categories)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.categories.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // ---------- 4b) products ----------
    {
      const localByUuid = new Map(
        tx
          .select()
          .from(schema.products)
          .all()
          .map((r) => [r.uuid, r] as const),
      );
      const seen = new Set<string>();
      for (const incoming of rows.products) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("products", incoming.uuid, () =>
            tx
              .insert(schema.products)
              .values({
                ...rest,
                storeId: localStoreId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("products", incoming, cur, () =>
          tx
            .update(schema.products)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.products.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // ---------- 4c) customers ----------
    {
      const localByUuid = localCustomersByUuid() as Map<
        string,
        (typeof schema.customers.$inferSelect)
      >;
      const seen = new Set<string>();
      for (const incoming of rows.customers) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("customers", incoming.uuid, () =>
            tx
              .insert(schema.customers)
              .values({
                ...rest,
                storeId: localStoreId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("customers", incoming, cur, () =>
          tx
            .update(schema.customers)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.customers.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // ---------- 4d) contracts ----------
    {
      const localByUuid = new Map(
        tx
          .select()
          .from(schema.contracts)
          .all()
          .map((r) => [r.uuid, r] as const),
      );
      const seen = new Set<string>();
      for (const incoming of rows.contracts) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const customerId = resolveFk(
          "contracts",
          incoming.uuid,
          incoming.customerId,
          snapCustomers,
          localCustomersByUuid,
          { required: true, label: "زبون" },
        );
        if (customerId == null) continue;
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("contracts", incoming.uuid, () =>
            tx
              .insert(schema.contracts)
              .values({
                ...rest,
                storeId: localStoreId,
                customerId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("contracts", incoming, cur, () =>
          tx
            .update(schema.contracts)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              customerId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.contracts.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // ---------- 4e) contract_items ----------
    {
      const localByUuid = new Map(
        tx
          .select()
          .from(schema.contractItems)
          .all()
          .map((r) => [r.uuid, r] as const),
      );
      const seen = new Set<string>();
      for (const incoming of rows.contract_items) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const contractId = resolveFk(
          "contract_items",
          incoming.uuid,
          incoming.contractId,
          snapContracts,
          localContractsByUuid,
          { required: true, label: "عقد" },
        );
        if (contractId == null) continue;
        const productId = resolveFk(
          "contract_items",
          incoming.uuid,
          incoming.productId,
          snapProducts,
          localProductsByUuid,
          { required: false, label: "منتج" },
        );
        const categoryId = resolveFk(
          "contract_items",
          incoming.uuid,
          incoming.categoryId,
          snapCategories,
          localCategoriesByUuid,
          { required: false, label: "فئة" },
        );
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("contract_items", incoming.uuid, () =>
            tx
              .insert(schema.contractItems)
              .values({
                ...rest,
                storeId: localStoreId,
                contractId,
                productId,
                categoryId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("contract_items", incoming, cur, () =>
          tx
            .update(schema.contractItems)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              contractId,
              productId,
              categoryId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.contractItems.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // ---------- 4f) installments ----------
    const deferredSplits: { uuid: string; parentInt: number }[] = [];
    {
      const localByUuid = localInstallmentsByUuid() as Map<
        string,
        (typeof schema.installments.$inferSelect)
      >;
      const seen = new Set<string>();
      for (const incoming of rows.installments) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const contractItemId = resolveFk(
          "installments",
          incoming.uuid,
          incoming.contractItemId,
          snapItems,
          localItemsByUuid,
          { required: true, label: "بند عقد" },
        );
        if (contractItemId == null) continue;
        const contractId = resolveFk(
          "installments",
          incoming.uuid,
          incoming.contractId,
          snapContracts,
          localContractsByUuid,
          { required: true, label: "عقد" },
        );
        if (contractId == null) continue;
        const customerId = resolveFk(
          "installments",
          incoming.uuid,
          incoming.customerId,
          snapCustomers,
          localCustomersByUuid,
          { required: true, label: "زبون" },
        );
        if (customerId == null) continue;
        // splitParentId: قد يكون الأب لاحقًا في نفس الجدول → تأجيل الحل
        let splitParentId: number | null = null;
        if (incoming.splitParentId != null) {
          splitParentId = resolveFk(
            "installments",
            incoming.uuid,
            incoming.splitParentId,
            snapInstallments,
            localInstallmentsByUuid,
            { required: false, label: "قسط الأب" },
          );
          if (
            splitParentId == null &&
            snapInstallments.has(incoming.splitParentId)
          ) {
            deferredSplits.push({
              uuid: incoming.uuid,
              parentInt: incoming.splitParentId,
            });
          }
        }
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("installments", incoming.uuid, () =>
            tx
              .insert(schema.installments)
              .values({
                ...rest,
                storeId: localStoreId,
                contractItemId,
                contractId,
                customerId,
                splitParentId,
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        // حماية الحالة: لا رجوع من محسوم إلى pending
        if (installmentStatusBlocked(cur.status, incoming.status)) {
          summary.keptLocalStatus++;
          continue;
        }
        applyUpdateIfNewer("installments", incoming, cur, () =>
          tx
            .update(schema.installments)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              contractItemId,
              contractId,
              customerId,
              splitParentId,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.installments.uuid, incoming.uuid))
            .run(),
        );
      }
    }

    // حل splitParentId المؤجَّل (الأب أُدرج خلال نفس الجولة)
    if (deferredSplits.length > 0) {
      for (const d of deferredSplits) {
        const parentLocalId = resolveFk(
          "installments",
          d.uuid,
          d.parentInt,
          snapInstallments,
          localInstallmentsByUuid,
          { required: false, label: "قسط الأب" },
        );
        if (parentLocalId != null) {
          tx.update(schema.installments)
            .set({ splitParentId: parentLocalId })
            .where(eq(schema.installments.uuid, d.uuid))
            .run();
        }
      }
    }

    // ---------- 4g) payments ----------
    {
      const localByUuid = new Map(
        tx
          .select()
          .from(schema.payments)
          .all()
          .map((r) => [r.uuid, r] as const),
      );
      const seen = new Set<string>();
      for (const incoming of rows.payments) {
        if (seen.has(incoming.uuid)) continue;
        seen.add(incoming.uuid);
        if (originUuidOf(incoming.deviceId) === localDeviceUuid) {
          summary.skippedSelf++;
          continue;
        }
        const customerId = resolveFk(
          "payments",
          incoming.uuid,
          incoming.customerId,
          snapCustomers,
          localCustomersByUuid,
          { required: true, label: "زبون" },
        );
        if (customerId == null) continue;
        const contractItemId = resolveFk(
          "payments",
          incoming.uuid,
          incoming.contractItemId,
          snapItems,
          localItemsByUuid,
          { required: false, label: "بند عقد" },
        );
        const installmentId = resolveFk(
          "payments",
          incoming.uuid,
          incoming.installmentId,
          snapInstallments,
          localInstallmentsByUuid,
          { required: false, label: "قسط" },
        );
        const { id: _omit, ...rest } = incoming;
        const cur = localByUuid.get(incoming.uuid);
        if (!cur) {
          insertRow("payments", incoming.uuid, () =>
            tx
              .insert(schema.payments)
              .values({
                ...rest,
                storeId: localStoreId,
                customerId,
                contractItemId,
                installmentId,
                createdBy: null, // مستخدمو الجهاز الآخر غير مترجمين — المرحلة 1
                deviceId: originLocalId(incoming.deviceId),
              })
              .run(),
          );
          continue;
        }
        applyUpdateIfNewer("payments", incoming, cur, () =>
          tx
            .update(schema.payments)
            .set({
              ...rest,
              id: cur.id,
              storeId: localStoreId,
              customerId,
              contractItemId,
              installmentId,
              createdBy: null,
              deviceId: originLocalId(incoming.deviceId),
            })
            .where(eq(schema.payments.uuid, incoming.uuid))
            .run(),
        );
      }
    }
  });

  return summary;
}

// ============================================================
// تسمية الملف
// ============================================================

export function defaultSyncFileName(storeName: string, exportedAt: Date): string {
  const safe = (storeName || "store")
    .replace(/[\\/:*?"<>|\s]+/g, "_")
    .slice(0, 40);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    exportedAt.getUTCFullYear() +
    pad(exportedAt.getUTCMonth() + 1) +
    pad(exportedAt.getUTCDate()) +
    "-" +
    pad(exportedAt.getUTCHours()) +
    pad(exportedAt.getUTCMinutes());
  return `YasSync_${safe}_${stamp}${SYNC_FILE_EXTENSION}`;
}