// backend/modules/contracts/contracts.schema.ts
// Zod schemas للعقود وبنود العقد.

import { z } from "zod";

// --- Create Contract Item (البند الكامل مع توليد الأقساط) ---
// هذا يُنشئ العقد الأب إذا لم يوجد + البند + كل الأقساط في transaction واحدة.
export const createContractItemSchema = z.object({
  customerId: z.number().int().positive("الزبون مطلوب."),
  productId: z.number().int().positive("المنتج مطلوب."),
  // خطة الأقساط
  sellingPrice: z.number().positive("سعر البيع مطلوب."),
  amount: z.number().positive("مبلغ القسط مطلوب."),
  nbrEcheance: z.number().int().min(1, "عدد الأقساط مطلوب.").max(120),
  jourPrel: z.number().int().refine((v) => v === 10 || v === 30, {
    message: "يوم الاقتطاع: 10 أو 30 فقط.",
  }),
  ddebut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "DDebut بصيغة ISO (yyyy-mm-dd)."),
  notes: z.string().max(500).optional(),
});

export const contractItemIdSchema = z.object({
  id: z.number().int().positive(),
});

export const contractIdSchema = z.object({
  id: z.number().int().positive(),
});

export const getByCustomerSchema = z.object({
  customerId: z.number().int().positive(),
});

export type CreateContractItemInput = z.infer<typeof createContractItemSchema>;

