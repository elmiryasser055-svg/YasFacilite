// backend/modules/debits/debits.controller.ts

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import {
  getMonthlyDebitsSchema,
  exportBalayageSchema,
  importRetourSchema,
  updateInstallmentStatusSchema,
} from "./debits.schema";
import * as debitsService from "./debits.service";

// شاشة الأقساط — requireAuth فقط
export const getMonthlyController = requireAuth(async (input, session) =>
  withValidation(getMonthlyDebitsSchema, (validInput) =>
    debitsService.getMonthlyDebits(validInput, session)
  )(input)
);

// تصدير BALAYAGE — debits.exportBalayage
export const exportBalayageController = requireAuth(
  requirePermission("debits.exportBalayage", async (input, session) =>
    withValidation(exportBalayageSchema, (validInput) =>
      debitsService.exportBalayageFile(validInput, session)
    )(input)
  )
);

// استيراد RETOUR — debits.importRetour
export const importRetourController = requireAuth(
  requirePermission("debits.importRetour", async (input, session) =>
    withValidation(importRetourSchema, (validInput) =>
      debitsService.importRetourFile(validInput, session)
    )(input)
  )
);

// تحديث حالة قسط — requireAuth (للمراجعة اليدوية)
export const updateStatusController = requireAuth(async (input, session) =>
  withValidation(updateInstallmentStatusSchema, (validInput) =>
    debitsService.updateInstallmentStatus(
      validInput.installmentId,
      validInput.status,
      session
    )
  )(input)
);

