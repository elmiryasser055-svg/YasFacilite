// backend/modules/print/print.controller.ts
// طبقة التحكم لوحدة الطباعة.

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { getPrelevementDataSchema } from "./print.schema";
import * as printService from "./print.service";

// جلب بيانات نموذج DEMANDE DE PRELEVEMENT لبند — print.view
export const getPrelevementDataController = requireAuth(
  requirePermission("print.view", async (input, session) =>
    withValidation(getPrelevementDataSchema, (validInput) =>
      printService.getPrelevementData(validInput, session)
    )(input)
  )
);
