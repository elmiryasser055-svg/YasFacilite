"use strict";
// backend/modules/auth/auth.schema.ts
// Zod schemas للتحقق من مدخلات المصادقة.
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginSchema = exports.setupInitialSchema = void 0;
const zod_1 = require("zod");
// --- Setup Initial (أول إقلاع — إنشاء المالك والمحل) ---
exports.setupInitialSchema = zod_1.z.object({
    fullName: zod_1.z.string().min(3, "الاسم الكامل مطلوب (3 أحرف على الأقل).").max(100),
    username: zod_1.z
        .string()
        .min(3, "اسم المستخدم مطلوب (3 أحرف على الأقل).")
        .max(30)
        .regex(/^[a-zA-Z0-9_]+$/, "اسم المستخدم: أحرف لاتينية وأرقام فقط."),
    password: zod_1.z
        .string()
        .min(6, "كلمة المرور مطلوبة (6 أحرف على الأقل).")
        .max(100),
    storeName: zod_1.z.string().min(2, "اسم المحل مطلوب.").max(100),
    storeCcp: zod_1.z
        .string()
        .length(10, "CCP المحل يجب أن يكون 10 أرقام.")
        .regex(/^\d{10}$/, "CCP المحل: 10 أرقام فقط."),
    storeCcpKey: zod_1.z
        .string()
        .min(1, "مفتاح CCP المحل مطلوب.")
        .max(2),
});
// --- Login ---
exports.loginSchema = zod_1.z.object({
    username: zod_1.z.string().min(1, "اسم المستخدم مطلوب.").max(30),
    password: zod_1.z.string().min(1, "كلمة المرور مطلوبة.").max(100),
});
