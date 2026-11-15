// backend/modules/auth/auth.service.ts
// منطق المصادقة + إدارة الجلسة.
// لا يستورد electron أو ipcMain — قابل للاختبار منفردًا.

import { eq, and } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { users, stores, devices } from "../../../db/schema";
import {
  hashPassword,
  verifyPassword,
  createSession,
  type Session,
} from "../../lib/auth";
import {
  getEffectivePermissions,
  jsonToPermissions,
  permissionsToJson,
} from "../../lib/permissions";
import { logChange, generateUuid } from "../../lib/sync";
import {
  NotFoundError,
  BusinessRuleError,
  UnauthorizedError,
} from "../../middleware/errors";
import type { SetupInitialInput, LoginInput } from "./auth.schema";

// ============================================================
// isInitialized — هل أُنشئ المالك الأول؟
// ============================================================

export async function isInitialized(): Promise<{ isInitialized: boolean }> {
  const db = getDb();
  const owner = db
    .select()
    .from(users)
    .where(and(eq(users.role, "owner"), eq(users.isActive, true)))
    .limit(1)
    .all();
  return { isInitialized: owner.length > 0 };
}

// ============================================================
// setupInitial — إنشاء المالك + المحل + الجهاز (أول إقلاع)
// ============================================================

export async function setupInitial(
  input: SetupInitialInput
): Promise<{ success: true }> {
  const db = getDb();

  // التحقق: لا يجب أن يكون هناك مالك بالفعل
  const { isInitialized: already } = await isInitialized();
  if (already) {
    throw new BusinessRuleError("النظام مُهيّأ بالفعل. سجّل الدخول.");
  }

  // إنشاء المحل
  const storeUuid = generateUuid();
  const store = db
    .insert(stores)
    .values({
      uuid: storeUuid,
      name: input.storeName,
      ccp: input.storeCcp,
      ccpKey: input.storeCcpKey,
    })
    .returning().get();

  logChange({
    tx: db,
    uuid: storeUuid,
    tableName: "stores",
    operation: "insert",
    data: store,
    session: { storeId: store.id, deviceId: 0, role: "owner", permissions: [], token: "", userId: 0, lastActivityAt: Date.now() } as unknown as Session,
  });

  // إنشاء الجهاز (جهاز افتراضي قبل التفعيل — يُحدّث لاحقًا)
  const deviceUuid = generateUuid();
  const device = db
    .insert(devices)
    .values({
      uuid: deviceUuid,
      storeId: store.id,
      name: "الجهاز الرئيسي",
      machineIdHash: "pending-activation",
    })
    .returning().get();

  // إنشاء المالك
  const passwordHash = await hashPassword(input.password);
  const userUuid = generateUuid();
  const owner = db
    .insert(users)
    .values({
      uuid: userUuid,
      storeId: store.id,
      username: input.username,
      passwordHash,
      fullName: input.fullName,
      role: "owner",
      permissions: permissionsToJson(getEffectivePermissions("owner", [])),
      isActive: true,
      deviceId: device.id,
    })
    .returning().get();

  logChange({
    tx: db,
    uuid: userUuid,
    tableName: "users",
    operation: "insert",
    data: { ...owner, passwordHash: "[REDACTED]" },
    session: {
      storeId: store.id,
      deviceId: device.id,
      role: "owner",
      permissions: [],
      token: "",
      userId: 0,
      lastActivityAt: Date.now(),
    } as unknown as Session,
  });

  return { success: true };
}

// ============================================================
// login — تسجيل الدخول وإنشاء جلسة IPC
// ============================================================

export async function login(
  input: LoginInput
): Promise<{
  token: string;
  userId: number;
  role: "owner" | "cashier";
  permissions: string[];
  storeId: number;
  storeName: string;
}> {
  const db = getDb();
  const user = db
    .select()
    .from(users)
    .where(and(eq(users.username, input.username), eq(users.isActive, true)))
    .limit(1)
    .all()[0];

  if (!user) {
    throw new UnauthorizedError("بيانات غير صحيحة.");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError("بيانات غير صحيحة.");
  }

  // قراءة المحل
  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, user.storeId))
    .limit(1)
    .all()[0];

  if (!store) {
    throw new NotFoundError("المحل غير موجود.");
  }

  // حساب الصلاحيات الفعلية
  const storedPerms = jsonToPermissions(user.permissions);
  const effectivePerms = getEffectivePermissions(user.role, storedPerms);

  // إنشاء جلسة IPC — يجب تمرير storeId و deviceId من المستخدم،
  // وإلا بقيا بالقيمتين الافتراضيتين (0) في ipcSession، فتفشل كل عملية
  // تتحقق من session.storeId بـ "المحل غير موجود" (لا يوجد store بـ id=0).
  const session = createSession(
    user.id,
    user.role,
    effectivePerms,
    user.storeId,
    user.deviceId ?? undefined
  );

  return {
    token: session.token,
    userId: user.id,
    role: user.role,
    permissions: effectivePerms,
    storeId: user.storeId,
    storeName: store.name,
  };
}

// ============================================================
// logout — إنهاء الجلسة
// ============================================================

export async function logout(): Promise<{ success: true }> {
  const { clearSession } = await import("../../lib/auth");
  clearSession();
  return { success: true };
}

// ============================================================
// refreshPermissions — إعادة قراءة صلاحيات المستخدم الحالي
// ============================================================

export async function refreshPermissions(
  session: Session
): Promise<{ permissions: string[] }> {
  const db = getDb();
  const user = db
    .select()
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1)
    .all()[0];

  if (!user) {
    throw new NotFoundError("المستخدم غير موجود.");
  }

  const storedPerms = jsonToPermissions(user.permissions);
  const effectivePerms = getEffectivePermissions(user.role, storedPerms);

  // تحديث الجلسة الحالية
  session.permissions = effectivePerms;

  return { permissions: effectivePerms };
}

