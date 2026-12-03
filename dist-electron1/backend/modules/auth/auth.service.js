"use strict";
// backend/modules/auth/auth.service.ts
// منطق المصادقة + إدارة الجلسة.
// لا يستورد electron أو ipcMain — قابل للاختبار منفردًا.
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.isInitialized = isInitialized;
exports.setupInitial = setupInitial;
exports.login = login;
exports.logout = logout;
exports.refreshPermissions = refreshPermissions;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const auth_1 = require("../../lib/auth");
const permissions_1 = require("../../lib/permissions");
const sync_1 = require("../../lib/sync");
const errors_1 = require("../../middleware/errors");
// ============================================================
// isInitialized — هل أُنشئ المالك الأول؟
// ============================================================
async function isInitialized() {
    const db = (0, db_1.getDb)();
    const owner = db
        .select()
        .from(schema_1.users)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.users.role, "owner"), (0, drizzle_orm_1.eq)(schema_1.users.isActive, true)))
        .limit(1)
        .all();
    return { isInitialized: owner.length > 0 };
}
// ============================================================
// setupInitial — إنشاء المالك + المحل + الجهاز (أول إقلاع)
// ============================================================
async function setupInitial(input) {
    const db = (0, db_1.getDb)();
    // التحقق: لا يجب أن يكون هناك مالك بالفعل
    const { isInitialized: already } = await isInitialized();
    if (already) {
        throw new errors_1.BusinessRuleError("النظام مُهيّأ بالفعل. سجّل الدخول.");
    }
    // إنشاء المحل
    const storeUuid = (0, sync_1.generateUuid)();
    const store = db
        .insert(schema_1.stores)
        .values({
        uuid: storeUuid,
        name: input.storeName,
        ccp: input.storeCcp,
        ccpKey: input.storeCcpKey,
    })
        .returning().get();
    (0, sync_1.logChange)({
        tx: db,
        uuid: storeUuid,
        tableName: "stores",
        operation: "insert",
        data: store,
        session: { storeId: store.id, deviceId: 0, role: "owner", permissions: [], token: "", userId: 0, lastActivityAt: Date.now() },
    });
    // إنشاء الجهاز (جهاز افتراضي قبل التفعيل — يُحدّث لاحقًا)
    const deviceUuid = (0, sync_1.generateUuid)();
    const device = db
        .insert(schema_1.devices)
        .values({
        uuid: deviceUuid,
        storeId: store.id,
        name: "الجهاز الرئيسي",
        machineIdHash: "pending-activation",
    })
        .returning().get();
    // إنشاء المالك
    const passwordHash = await (0, auth_1.hashPassword)(input.password);
    const userUuid = (0, sync_1.generateUuid)();
    const owner = db
        .insert(schema_1.users)
        .values({
        uuid: userUuid,
        storeId: store.id,
        username: input.username,
        passwordHash,
        fullName: input.fullName,
        role: "owner",
        permissions: (0, permissions_1.permissionsToJson)((0, permissions_1.getEffectivePermissions)("owner", [])),
        isActive: true,
        deviceId: device.id,
    })
        .returning().get();
    (0, sync_1.logChange)({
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
        },
    });
    return { success: true };
}
// ============================================================
// login — تسجيل الدخول وإنشاء جلسة IPC
// ============================================================
async function login(input) {
    const db = (0, db_1.getDb)();
    const user = db
        .select()
        .from(schema_1.users)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.users.username, input.username), (0, drizzle_orm_1.eq)(schema_1.users.isActive, true)))
        .limit(1)
        .all()[0];
    if (!user) {
        throw new errors_1.UnauthorizedError("بيانات غير صحيحة.");
    }
    const valid = await (0, auth_1.verifyPassword)(input.password, user.passwordHash);
    if (!valid) {
        throw new errors_1.UnauthorizedError("بيانات غير صحيحة.");
    }
    // قراءة المحل
    const store = db
        .select()
        .from(schema_1.stores)
        .where((0, drizzle_orm_1.eq)(schema_1.stores.id, user.storeId))
        .limit(1)
        .all()[0];
    if (!store) {
        throw new errors_1.NotFoundError("المحل غير موجود.");
    }
    // حساب الصلاحيات الفعلية
    const storedPerms = (0, permissions_1.jsonToPermissions)(user.permissions);
    const effectivePerms = (0, permissions_1.getEffectivePermissions)(user.role, storedPerms);
    // إنشاء جلسة IPC — يجب تمرير storeId و deviceId من المستخدم،
    // وإلا بقيا بالقيمتين الافتراضيتين (0) في ipcSession، فتفشل كل عملية
    // تتحقق من session.storeId بـ "المحل غير موجود" (لا يوجد store بـ id=0).
    const session = (0, auth_1.createSession)(user.id, user.role, effectivePerms, user.storeId, user.deviceId ?? undefined);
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
async function logout() {
    const { clearSession } = await Promise.resolve().then(() => __importStar(require("../../lib/auth")));
    clearSession();
    return { success: true };
}
// ============================================================
// refreshPermissions — إعادة قراءة صلاحيات المستخدم الحالي
// ============================================================
async function refreshPermissions(session) {
    const db = (0, db_1.getDb)();
    const user = db
        .select()
        .from(schema_1.users)
        .where((0, drizzle_orm_1.eq)(schema_1.users.id, session.userId))
        .limit(1)
        .all()[0];
    if (!user) {
        throw new errors_1.NotFoundError("المستخدم غير موجود.");
    }
    const storedPerms = (0, permissions_1.jsonToPermissions)(user.permissions);
    const effectivePerms = (0, permissions_1.getEffectivePermissions)(user.role, storedPerms);
    // تحديث الجلسة الحالية
    session.permissions = effectivePerms;
    return { permissions: effectivePerms };
}
