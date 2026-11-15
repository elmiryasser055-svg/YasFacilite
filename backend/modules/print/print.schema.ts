// backend/modules/print/print.schema.ts
// Zod schemas لوحدة الطباعة.

import { z } from "zod";

// --- جلب بيانات نموذج DEMANDE DE PRELEVEMENT لبند عقد ---
// المدخل: contractItemId (البند الذي نطبع نموذج اقتطاعه).
export const getPrelevementDataSchema = z.object({
  contractItemId: z.number().int().positive("معرّف البند مطلوب."),
});

export type GetPrelevementDataInput = z.infer<typeof getPrelevementDataSchema>;
