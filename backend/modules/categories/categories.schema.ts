
import { z } from "zod";

// --- Create ---
// الفئة = اسم + حساب CCP خاص. يوم الاقتطاع (jourPrel: 10/30) ليس للفئة —
// يُختار عند كل بند عقد (contracts.schema.ts). الفئات تُسجل من
// التسجيل الأولي أو الإعدادات وتُجلب في الواجهة من قاعدة البيانات.
export const createCategorySchema = z.object({
  name: z.string().min(1, "اسم الفئة مطلوب.").max(60, "الاسم طويل جدًا (الحد 60)."),
  ccpAccount: z
    .string()
    .min(1, "حساب CCP الخاص بالفئة مطلوب.")
    .regex(/^\d{10}$/, "حساب CCP: 10 أرقام (مع الأصفار البادئة)."),
  ccpKey: z.string().regex(/^\d{1,2}$/, "مفتاح CCP: 1 إلى 2 رقم.").optional(),
  notes: z.string().max(500).optional(),
  isActive: z.boolean().optional(),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

// --- Update (patch جزئي) ---
export const updateCategorySchema = z.object({
  id: z.number().int().positive(),
  patch: z
    .object({
      name: z.string().min(1, "اسم الفئة مطلوب.").max(60).optional(),
      ccpAccount: z
        .string()
        .regex(/^\d{10}$/, "حساب CCP: 10 أرقام (مع الأصفار البادئة).")
        .optional(),
      ccpKey: z.string().regex(/^\d{1,2}$/).optional(),
      notes: z.string().max(500).nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((p) => Object.keys(p).length > 0, {
      message: "لا توجد حقول لتعديلها.",
    }),
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

// --- Delete / GetById ---
export const categoryIdSchema = z.object({
  id: z.number().int().positive(),
});

// --- List (الكل أو النشطة فقط — الاختيار في العقود يستخدم activeOnly) ---
export const listCategoriesSchema = z
  .object({
    activeOnly: z.boolean().optional(),
  })
  .optional()
  .nullable();

export type ListCategoriesInput = z.infer<typeof listCategoriesSchema>;