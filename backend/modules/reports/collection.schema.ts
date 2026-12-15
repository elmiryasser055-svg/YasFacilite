// backend/modules/reports/collection.schema.ts
// بعد تنظيف القنوات الميتة بقي مخطط واحد فقط مستخدم فعليًا؛
// مخططات القنوات المحذوفة (getCollectionStats / getCollectionTrend /
// getOutstanding / getRiskCustomers) حُذفت معها.
import { z } from "zod";

export const receivablesByCustomerInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
});
