
import { z } from "zod";

// --- Setup Initial (أول إقلاع — إنشاء المالك والمحل) ---
// فئة اقتطاع تُنشأ ضمن التسجيل الأولي (اختيارية — يمكن إضافتها لاحقًا
// من الإعدادات). الفئة = اسم + حساب CCP خاص، يوم الاقتطاع (10/30)
// ليس للفئة — يُختار عند كل بند عقد.
const setupCategorySchema = z.object({
  name: z.string().min(1, "اسم الفئة مطلوب.").max(60, "الاسم طويل جدًا (الحد 60)."),
  ccpAccount: z
    .string()
    .regex(/^\d{10}$/, "حساب CCP: 10 أرقام (مع الأصفار البادئة)."),
  ccpKey: z.string().regex(/^\d{1,2}$/, "مفتاح CCP: 1 إلى 2 رقم.").optional(),
  notes: z.string().max(500).optional(),
});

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
  // فئات الاقطاع المُدخلة في التسجيل الأولي — تُحفظ في قاعدة البيانات
  // وتُجلب لاحقًا في كل الواجهات من categories:list
  categories: z
    .array(setupCategorySchema)
    .max(20, "الحد الأقصى 20 فئة في التسجيل الأولي.")
    .optional(),
});

// --- Login ---
// rememberMe — خاصية «تذكرني»: عند true تُحفظ هوية الجلسة في ملف
// داخل userData وتُسترجع تلقائيًا عند كل إقلاع (بقاء مدى الحياة حتى
// تسجيل الخروج أو إلغائها من الإعدادات). غيابها/false = إلغاء أي تذكر سابق.
export const loginSchema = z.object({
  username: z.string().min(1, "اسم المستخدم مطلوب.").max(30),
  password: z.string().min(1, "كلمة المرور مطلوبة.").max(100),
  rememberMe: z.boolean().optional(),
});

// --- استرجاع الجلسة المُذكَرة (تذكرني) ---
// يُستدعى من الـ renderer عند الإقلاع بالـ token المحفوظ لديه؛ متاح
// بدون مصادقة — فهو آلية المصادقة نفسها (التحقق يجري ضد الملف والـ DB).
export const resumeSchema = z.object({
  token: z.string().min(8, "Token الجلسة غير صالح.").max(64),
});

// --- تفعيل/إلغاء «تذكرني» من الإعدادات ---
export const setRememberMeSchema = z.object({
  enabled: z.boolean(),
});

// --- تحديث الحساب (تبويب المتجر والحساب) ---
// اسم المستخدم قابل للتغيير بنفس قواعد التسجيل الأولي (لاتيني/أرقام/_،
// 3-30) — والتفرد داخل المحل يُتحقق في الخدمة. الاسم الكامل كذلك.
export const updateProfileSchema = z.object({
  username: z
    .string()
    .min(3, "اسم المستخدم مطلوب (3 أحرف على الأقل).")
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, "اسم المستخدم: أحرف لاتينية وأرقام فقط."),
  fullName: z
    .string()
    .min(3, "الاسم الكامل مطلوب (3 أحرف على الأقل).")
    .max(100, "الاسم طويل جدًا (الحد 100)."),
});

// --- تغيير كلمة المرور ---
// التحقق من كلمة المرور الحالية يجري في الخدمة (bcrypt.compare) —
// الجديدة بنفس قاعدة التسجيل الأولي (6 أحرف على الأقل).
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة.").max(100),
  newPassword: z
    .string()
    .min(6, "كلمة المرور الجديدة مطلوبة (6 أحرف على الأقل).")
    .max(100, "كلمة المرور طويلة جدًا (الحد 100)."),
});

// --- استخراج الأنواع ---
export type SetupInitialInput = z.infer<typeof setupInitialSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResumeInput = z.infer<typeof resumeSchema>;
export type SetRememberMeInput = z.infer<typeof setRememberMeSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;