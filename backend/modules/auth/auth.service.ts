
import { eq, and, ne } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { users, stores, devices, categories } from "../../../db/schema";
import {
  hashPassword,
  verifyPassword,
  createSession,
  persistRememberedSession,
  readRememberedSession,
  forgetRememberedSession,
  type Session,
} from "../../lib/auth";
import {
  getEffectivePermissions,
  jsonToPermissions,
  permissionsToJson,
} from "../../lib/permissions";
import { logChange, generateUuid } from "../../lib/sync";
import { logger } from "../../lib/logger";
import {
  NotFoundError,
  BusinessRuleError,
  UnauthorizedError,
} from "../../middleware/errors";
import type {
  SetupInitialInput,
  LoginInput,
  ResumeInput,
  SetRememberMeInput,
  UpdateProfileInput,
  ChangePasswordInput,
} from "./auth.schema";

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
// + فئات الاقتطاع المُدخلة في التسجيل الأولي (اختيارية)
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

  // فئات الاقطاع المُدخلة في التسجيل الأولي (اختيارية).
  // الفئة = اسم + حساب CCP خاص يستقبل اقتطاعات بنودها — تُجلب لاحقًا
  // في قوائم البنود وصفحات العقود والاقتطاعات من قاعدة البيانات
  // (categories:list). التفرد بالاسم داخل المحل كما في categories.service.
  const seenNames = new Set<string>();
  for (const cat of input.categories ?? []) {
    const name = cat.name.trim();
    if (seenNames.has(name)) {
      throw new BusinessRuleError(`توجد فئة بنفس الاسم: ${name}`);
    }
    seenNames.add(name);

    const catUuid = generateUuid();
    const category = db
      .insert(categories)
      .values({
        uuid: catUuid,
        storeId: store.id,
        name,
        ccpAccount: cat.ccpAccount,
        ccpKey: cat.ccpKey ?? "00",
        notes: cat.notes ?? null,
        isActive: true,
        deviceId: device.id,
      })
      .returning().get();

    logChange({
      tx: db,
      uuid: catUuid,
      tableName: "categories",
      operation: "insert",
      data: category,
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
  }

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

  // خاصية «تذكرني» — مدى الحياة: مع تحديد المربع تُحفظ هوية الجلسة
  // وتُسترجع تلقائيًا عند كل إقلاع؛ بدونه تُحذف أي جلسة مُذكَرة سابقة.
  if (input.rememberMe === true) {
    persistRememberedSession(session);
  } else {
    forgetRememberedSession();
  }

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
// resume — استرجاع الجلسة المُذكَرة (تذكرني — مدى الحياة)
// يُستدعى عند إقلاع الـ renderer بالـ token المحفوظ لديه، وأيضًا عند
// إقلاع main process (restoreRememberedSessionAtStartup). يتحقق من
// الملف + المستخدم في الـ DB ثم يعيد إنشاء جلسة IPC بنفس الـ token.
// ============================================================

const RESUME_INVALID = "انتهت الجلسة المحفوظة. سجّل الدخول من جديد.";

export async function resume(
  input: ResumeInput
): Promise<{
  token: string;
  userId: number;
  role: "owner" | "cashier";
  permissions: string[];
  storeId: number;
  storeName: string;
}> {
  const remembered = readRememberedSession();
  if (!remembered || remembered.token !== input.token) {
    throw new UnauthorizedError(RESUME_INVALID);
  }

  const db = getDb();
  const user = db
    .select()
    .from(users)
    .where(and(eq(users.id, remembered.userId), eq(users.isActive, true)))
    .limit(1)
    .all()[0];

  if (!user) {
    forgetRememberedSession();
    throw new UnauthorizedError(RESUME_INVALID);
  }

  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, user.storeId))
    .limit(1)
    .all()[0];

  if (!store) {
    forgetRememberedSession();
    throw new NotFoundError("المحل غير موجود.");
  }

  const storedPerms = jsonToPermissions(user.permissions);
  const effectivePerms = getEffectivePermissions(user.role, storedPerms);

  // إعادة إنشاء جلسة IPC بنفس الـ token — حتى يطابق ما يحفظه renderer.
  const session = createSession(
    user.id,
    user.role,
    effectivePerms,
    user.storeId,
    user.deviceId ?? undefined,
    remembered.token
  );

  // تحديث savedAt — الجلسة المُذكَرة تبقى حيّة ما دام المستخدم نشطًا.
  persistRememberedSession(session);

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
// restoreRememberedSessionAtStartup — استرجاع صامت عند إقلاع التطبيق
// تُستدعى من main process (initBackend) قبل فتح النافذة: إن سجّل
// المستخدم سابقًا مع «تذكرني» تُعاد جلسة IPC فورًا — بلا شاشة دخول.
// ============================================================

export function restoreRememberedSessionAtStartup(): void {
  const remembered = readRememberedSession();
  if (!remembered) return;
  resume({ token: remembered.token }).catch(() => {
    // جلسة تالفة (مستخدم محذوف/موقوف، محل غير موجود...) — تُنسى.
    forgetRememberedSession();
  });
}

// ============================================================
// getRememberMe / setRememberMe — قراءة وتفعيل/إلغاء «تذكرني» من الإعدادات
// ============================================================

export async function getRememberMe(
  session: Session
): Promise<{ enabled: boolean }> {
  const remembered = readRememberedSession();
  return {
    enabled:
      remembered != null && remembered.token === session.token,
  };
}

export async function setRememberMe(
  input: SetRememberMeInput,
  session: Session
): Promise<{ enabled: boolean }> {
  if (input.enabled) {
    persistRememberedSession(session);
  } else {
    forgetRememberedSession();
  }
  return { enabled: input.enabled };
}

// ============================================================
// logout — إنهاء الجلسة
// ============================================================

export async function logout(): Promise<{ success: true }> {
  const { clearSession, forgetRememberedSession } = await import(
    "../../lib/auth"
  );
  // تسجيل الخروج الصريح يُنهي خاصية «تذكرني» أيضًا —
  // لن يبقى المستخدم مسجّلاً عند إقلاع التطبيق التالي.
  forgetRememberedSession();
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

// ============================================================
// getSessionUser — بيانات المستخدم الحالي للعرض (تبويب الحساب)
// ============================================================

export async function getSessionUser(session: Session): Promise<{
  id: number;
  username: string;
  fullName: string;
  role: "owner" | "cashier";
}> {
  const db = getDb();
  const user = db
    .select()
    .from(users)
    .where(and(eq(users.id, session.userId), eq(users.isActive, true)))
    .limit(1)
    .all()[0];

  if (!user) {
    throw new NotFoundError("المستخدم غير موجود.");
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
  };
}

// ============================================================
// updateProfile — تعديل اسم المستخدم والاسم الكامل للمستخدم الحالي
// username بنفس قواعد التسجيل الأولي، والتفرد داخل المحل يُتحقق هنا
// (فهرس users_store_username_idx: store + username)
// ============================================================

export async function updateProfile(
  input: UpdateProfileInput,
  session: Session
): Promise<{ id: number; username: string; fullName: string }> {
  const db = getDb();
  const username = input.username.trim();
  const fullName = input.fullName.trim();

  const user = db
    .select()
    .from(users)
    .where(and(eq(users.id, session.userId), eq(users.isActive, true)))
    .limit(1)
    .all()[0];

  if (!user) {
    throw new NotFoundError("المستخدم غير موجود.");
  }

  // تفرد اسم المستخدم داخل المحل — باستثناء المستخدم الحالي نفسه
  if (username !== user.username) {
    const dup = db
      .select()
      .from(users)
      .where(
        and(
          eq(users.storeId, user.storeId),
          eq(users.username, username),
          eq(users.isActive, true),
          ne(users.id, user.id)
        )
      )
      .limit(1)
      .all();
    if (dup.length > 0) {
      throw new BusinessRuleError("اسم المستخدم هذا محجوز مسبقًا. اختر غيره.");
    }
  }

  const updated = db
    .update(users)
    .set({ username, fullName, updatedAt: new Date().toISOString() })
    .where(eq(users.id, user.id))
    .returning().get();

  logChange({
    tx: db,
    uuid: user.uuid,
    tableName: "users",
    operation: "update",
    data: updated,
    session,
  });

  logger.info(
    `[auth] تحديث الحساب #${user.id} في المحل ${session.storeId}`
  );

  return {
    id: updated.id,
    username: updated.username,
    fullName: updated.fullName,
  };
}

// ============================================================
// changePassword — تغيير كلمة المرور
// تُتحقق كلمة المرور الحالية أولًا (bcrypt.compare) — الجلسة تبقى
// صالحة بعد التغيير ولا يلزم تسجيل دخول جديد.
// ============================================================

export async function changePassword(
  input: ChangePasswordInput,
  session: Session
): Promise<{ success: true }> {
  const db = getDb();
  const user = db
    .select()
    .from(users)
    .where(and(eq(users.id, session.userId), eq(users.isActive, true)))
    .limit(1)
    .all()[0];

  if (!user) {
    throw new NotFoundError("المستخدم غير موجود.");
  }

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new BusinessRuleError("كلمة المرور الحالية غير صحيحة.");
  }

  const passwordHash = await hashPassword(input.newPassword);
  db
    .update(users)
    .set({ passwordHash, updatedAt: new Date().toISOString() })
    .where(eq(users.id, user.id))
    .run();

  // سجل التغيير دون الهاش أبدًا (نفس أسلوب setupInitial)
  logChange({
    tx: db,
    uuid: user.uuid,
    tableName: "users",
    operation: "update",
    data: { id: user.id, passwordHash: "[REDACTED]" },
    session,
  });

  logger.info(
    `[auth] تغيير كلمة المرور للمستخدم #${user.id} في المحل ${session.storeId}`
  );

  return { success: true };
}