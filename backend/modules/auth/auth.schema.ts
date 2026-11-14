// backend/modules/auth/auth.schema.ts
// Zod schemas للتحقق من مدخلات المصادقة.

import { z } from "zod";

// --- Setup Initial (أول إقلاع — إنشاء المالك والمحل) ---
export const setupInitialSchema = z.object({
  fullName: z.string().min(3, "الاسم الكامل مطلوب (3 أحرف على الأقل).").max(100),
  username: z
    .string()
    .min(3, "اسم المستخدم مطلوب (3 أحرف على الأقل).")
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, "اسم المستخدم: أحرف لاتينية وأرقام فقط."),
  password: z
    .string()
    .min(6, "كلمة المرور مطلوبة (6 أحرف على الأقل).")
    .max(100),
  storeName: z.string().min(2, "اسم المحل مطلوب.").max(100),
  storeCcp: z
    .string()
    .length(10, "CCP المحل يجب أن يكون 10 أرقام.")
    .regex(/^\d{10}$/, "CCP المحل: 10 أرقام فقط."),
  storeCcpKey: z
    .string()
    .min(1, "مفتاح CCP المحل مطلوب.")
    .max(2),
});

// --- Login ---
export const loginSchema = z.object({
  username: z.string().min(1, "اسم المستخدم مطلوب.").max(30),
  password: z.string().min(1, "كلمة المرور مطلوبة.").max(100),
});

// --- استخراج الأنواع ---
export type SetupInitialInput = z.infer<typeof setupInitialSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

