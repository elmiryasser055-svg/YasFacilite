
import {
  collectionStatsInputSchema,
  collectionTrendInputSchema,
  receivablesByCustomerInputSchema,
} from "./collection.schema";
import * as collectionService from "./collection.service";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { withValidation } from "../../middleware/ipcValidate";

// إحصائيات تحصيل شهر محدد
export const getCollectionStats = requireAuth(
  async (input: any, session: any) =>
    withValidation(collectionStatsInputSchema, (validInput) =>
      collectionService.getCollectionStats(session.storeId, validInput)
    )(input)
);

// اتجاه 12 شهرًا: مستحق / محصّل / محجوب
export const getCollectionTrend = requireAuth(
  async (input: any, session: any) =>
    withValidation(collectionTrendInputSchema, (validInput) =>
      collectionService.getCollectionTrend(session.storeId, validInput)
    )(input)
);

// المتأخرات مجمّعة حسب الزبون (مقسّمة صفحات) — تبويب المتأخرات
export const getReceivablesByCustomer = requireAuth(
  async (input: any, session: any) =>
    withValidation(receivablesByCustomerInputSchema, (validInput) =>
      collectionService.getReceivablesByCustomer(session.storeId, validInput)
    )(input)
);