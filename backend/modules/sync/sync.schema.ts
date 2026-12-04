// backend/modules/sync/sync.schema.ts
// YasFacilite — مخططات مدخلات قنوات المزامنة الملفية.

import { z } from "zod";

// التصدير: كلمة مرور اختيارية لحماية الملف (يُستحسن — الملف يحوي CCP الزبائن)
export const syncExportSchema = z.object({
  password: z.string().trim().max(128).optional(),
});

// الفحص والاستيراد: مسار ملف اختياري (بدونه يفتح حوار الاختيار)
// + كلمة مرور اختيارية (مطلوبة فقط إن كان الملف محميًا)
export const syncFileSchema = z.object({
  filePath: z.string().trim().max(1000).optional(),
  password: z.string().max(128).optional(),
});

export type SyncExportInput = z.infer<typeof syncExportSchema>;
export type SyncFileInput = z.infer<typeof syncFileSchema>;