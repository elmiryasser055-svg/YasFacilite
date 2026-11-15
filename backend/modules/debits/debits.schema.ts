// backend/modules/debits/debits.schema.ts
// Zod schemas للأقساط والدورة الشهرية.

import { z } from "zod";

// --- شاشة اقتطاعات الشهر ---
export const getMonthlyDebitsSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
  jourPrel: z.number().int().refine((v) => v === 10 || v === 30),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
});

// --- تصدير ETAT BALAYAGE ---
export const exportBalayageSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
  jourPrel: z.number().int().refine((v) => v === 10 || v === 30),
});

// --- استيراد RETOUR ---
export const importRetourSchema = z.object({
  filePath: z.string().min(1, "مسار ملف RETOUR مطلوب."),
});

// --- تحديث حالة قسط ---
export const updateInstallmentStatusSchema = z.object({
  installmentId: z.number().int().positive(),
  status: z.enum([
    "pending",
    "deducted",
    "rejected",
    "opposition",
    "account_closed",
    "manual_paid",
  ]),
});

export type GetMonthlyDebitsInput = z.infer<typeof getMonthlyDebitsSchema>;
export type ExportBalayageInput = z.infer<typeof exportBalayageSchema>;
export type ImportRetourInput = z.infer<typeof importRetourSchema>;

