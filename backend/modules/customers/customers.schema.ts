// backend/modules/customers/customers.schema.ts
// Zod schemas للزبائن.

import { z } from "zod";

// --- Create ---
export const createCustomerSchema = z.object({
  firstName: z.string().min(2, "الاسم مطلوب (حرفان على الأقل).").max(50),
  lastName: z.string().min(2, "اللقب مطلوب (حرفان على الأقل).").max(50),
  ccp: z
    .string()
    .min(1, "CCP مطلوب.")
    .max(10, "CCP: 10 أرقام كحد أقصى.")
    .regex(/^\d+$/, "CCP: أرقام فقط."),
  ccpKey: z.string().min(1).max(2).regex(/^\d+$/, "مفتاح CCP: أرقام فقط."),
  phone: z.string().max(20).optional(),
  address: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

// --- Update ---
export const updateCustomerSchema = z.object({
  id: z.number().int().positive(),
  firstName: z.string().min(2).max(50).optional(),
  lastName: z.string().min(2).max(50).optional(),
  ccp: z.string().min(1).max(10).regex(/^\d+$/).optional(),
  ccpKey: z.string().min(1).max(2).regex(/^\d+$/).optional(),
  phone: z.string().max(20).optional(),
  address: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

// --- ID lookup ---
export const customerIdSchema = z.object({ id: z.number().int().positive() });

// --- Delete ---
// deleteContracts: اختياري (default false) — عند true تُحذف كل عقود الزبون
// وبنوده وأقساطه معه (نافذة «هل تريد حذف عقوده أيضًا؟» في صفحة الزبائن).
// عند false يُحذف الزبون وحده وتبقى عقوده كسجلات تاريخية غير مرئية.
export const deleteCustomerSchema = z.object({
  id: z.number().int().positive(),
  deleteContracts: z.boolean().optional().default(false),
});

// --- Search ---
// .trim() يقصّ الفراغات الطرفية قبل الوصول للـ service — خط الدفاع الأول
// ضد خلل «مسافة في البحث ⇒ لا نتائج» (الدالة نفسها تطبّع النص أيضًا).
//
// includeDeleted (افتراضي false):
//   صفحة العقود تمرر true حتى تظل عقود الزبون المحذوف بخيار «الإبقاء على
//   عقوده» قابلة للتصفح — الزبون المحذوف يظهر في قائمة العقود فقط إن كان
//   يملك عقدًا واحدًا غير محذوف (فلتر EXISTS داخل الـ service)، مع شارة
//   «زبون محذوف» في الواجهة. صفحة الزبائن لا تمرره فتظل القائمة نظيفة.
//
// categoryId (اختياري — صفحة الطباعة):
//   فلتر فئة الاقتطاع المحفوظة في قاعدة البيانات — يُقصّ النتائج على
//   الزبائن الذين لديهم بند واحد فأكثر في هذه الفئة عبر عقد غير محذوف
//   (فلتر EXISTS داخل الـ service). بدون الفلتر = القائمة كاملة.
export const searchCustomersSchema = z.object({
  query: z.string().trim().max(100),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(30),
  includeDeleted: z.boolean().optional().default(false),
  categoryId: z.number().int().positive().optional(),
});

// --- استخراج الأنواع ---
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type SearchCustomersInput = z.infer<typeof searchCustomersSchema>;
