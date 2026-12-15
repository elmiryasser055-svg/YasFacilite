// backend/modules/reports/collection.controller.ts
// بعد تنظيف القنوات الميتة: فقط ما تسجله collection.ipc.ts فعليًا.
import { receivablesByCustomerInputSchema } from "./collection.schema";
import * as collectionService from "./collection.service";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { withValidation } from "../../middleware/ipcValidate";

// المتأخرات مجمّعة حسب الزبون (مقسّمة صفحات) — تبويب المتأخرات
export const getReceivablesByCustomer = requireAuth(
  async (input: any, session: any) =>
    withValidation(receivablesByCustomerInputSchema, (validInput) =>
      collectionService.getReceivablesByCustomer(session.storeId, validInput)
    )(input)
);
