// backend/lib/auth.ts
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import type { Permission } from "./permissions";
import { getEnv } from "./env";

const SALT_ROUNDS = 12;

export interface Session {
  token: string;
  userId: number;
  role: "owner" | "cashier";
  permissions: Permission[];
  storeId: number;
  deviceId?: number;
  lastActivityAt: number;
}

let ipcSession: Session | null = null;
const httpSessionStorage = new AsyncLocalStorage<Session>();

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export function createSession(
  userId: number,
  role: "owner" | "cashier",
  permissions: Permission[],
  storeId: number = 0,
  deviceId?: number,
  existingToken?: string
): Session {
  ipcSession = {
    // existingToken — عند استرجاع جلسة «تذكرني» يُعاد استخدام الـ token نفسه
    // حتى يطابق ما يحفظه الـ renderer في localStorage (zustand persist).
    token: existingToken ?? randomUUID(),
    userId,
    role,
    permissions,
    storeId,
    deviceId,
    lastActivityAt: Date.now(),
  };
  return ipcSession;
}

export function getCurrentSession(): Session | null {
  const httpSession = httpSessionStorage.getStore();
  if (httpSession) {
    const idle = Date.now() - httpSession.lastActivityAt;
    if (8 * 60 * 60 * 1000 > 0 && idle > 8 * 60 * 60 * 1000) return null;
    return httpSession;
  }
  return ipcSession;
}

export function touchSession() {
  const httpSession = httpSessionStorage.getStore();
  if (httpSession) {
    httpSession.lastActivityAt = Date.now();
    return;
  }
  if (ipcSession) ipcSession.lastActivityAt = Date.now();
}

export function clearSession() {
  ipcSession = null;
}

export function runWithHttpSession<T>(
  session: Session,
  fn: () => Promise<T>
): Promise<T> {
  return httpSessionStorage.run(session, fn);
}

// ============================================================
// الجلسة المُذكَرة — خاصية «تذكرني» (مدى الحياة)
// ============================================================
// عند تسجيل الدخول مع «تذكرني» تُحفظ هوية الجلسة (token + userId) في ملف
// JSON داخل مجلد userData (بجوار app.sqlite). عند إقلاع التطبيق يُسترجع
// الـ ipcSession من هذا الملف بعد التحقق من المستخدم في الـ DB — فيبقى
// المستخدم مسجّلاً الدخول مدى الحياة، حتى يسجّل الخروج بنفسه أو يُلغي
// «تذكرني» من الإعدادات (أو عند الدخول دون تحديد المربع).
// لا تُحفظ كلمة المرور ولا أي بيانات حساسة — فقط الـ token الذي يُعاد
// إنشاؤه من قاعدة البيانات (المستخدم + الصلاحيات + المحل) عند الاسترجاع.

interface RememberedSession {
  token: string;
  userId: number;
  savedAt: string;
}

function rememberedSessionPath(): string {
  return path.join(path.dirname(getEnv().DB_PATH), "session-remember.json");
}

/** حفظ الجلسة الحالية كجلسة مُذكَرة (تُسترجع تلقائيًا عند كل إقلاع). */
export function persistRememberedSession(session: Session): void {
  try {
    const data: RememberedSession = {
      token: session.token,
      userId: session.userId,
      savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(rememberedSessionPath(), JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("[auth] تعذّر حفظ الجلسة المُذكَرة:", err);
  }
}

/** قراءة الجلسة المُذكَرة المحفوظة (أو null إن لم توجد). */
export function readRememberedSession(): RememberedSession | null {
  try {
    const raw = fs.readFileSync(rememberedSessionPath(), "utf-8");
    const parsed = JSON.parse(raw) as Partial<RememberedSession>;
    if (
      typeof parsed.token === "string" &&
      parsed.token.length > 0 &&
      typeof parsed.userId === "number" &&
      Number.isFinite(parsed.userId)
    ) {
      return { token: parsed.token, userId: parsed.userId, savedAt: parsed.savedAt ?? "" };
    }
    return null;
  } catch {
    return null;
  }
}

/** حذف الجلسة المُذكَرة (تسجيل خروج صريح / إلغاء «تذكرني» / دخول بلا تذكر). */
export function forgetRememberedSession(): void {
  try {
    fs.rmSync(rememberedSessionPath(), { force: true });
  } catch {
    // الملف غير موجود أو تعذّر الحذف — لا شيء يجب فعله
  }
}

