// backend/modules/products/products.schema.ts
// Zod schemas للأجهزة الكهرومنزلية.

import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().min(2, "اسم الجهاز مطلوب.").max(100),
  description: z.string().max(500).optional(),
  costPrice: z.number().min(0).optional(),
  suggestedPrice: z.number().min(0).optional(),
  category: z.string().max(50).optional(),
  serialNumber: z.string().max(50).optional(),
});

export const updateProductSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional(),
  costPrice: z.number().min(0).optional(),
  suggestedPrice: z.number().min(0).optional(),
  category: z.string().max(50).optional(),
  serialNumber: z.string().max(50).optional(),
});

export const productIdSchema = z.object({ id: z.number().int().positive() });

// .trim() يقصّ الفراغات الطرفية قبل الوصول للـ service — خط الدفاع الأول
// ضد خلل «مسافة في البحث ⇒ لا نتائج» (الدالة نفسها تطبّع النص أيضًا).
export const searchProductsSchema = z.object({
  query: z.string().trim().max(100),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(30),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type SearchProductsInput = z.infer<typeof searchProductsSchema>;
