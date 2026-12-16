// backend/modules/debits/debits.controller.ts

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import {
  getMonthlyDebitsSchema,
  exportNewCustomersSchema,
  importRetourSchema,
  updateInstallmentStatusSchema,
  splitInstallmentSchema,
  unsplitInstallmentSchema,
} from "./debits.schema";
import * as debitsService from "./debits.service";

// شاشة الأقساط — requireAuth فقط
export const getMonthlyController = requireAuth(async (input, session) =>
  withValidation(getMonthlyDebitsSchema, (validInput) =>
    debitsService.getMonthlyDebits(validInput, session)
  )(input)
);

// تصدير الزبائن الحديثو التسجيل — debits.exportBalayage (قناة IPC
// باسمها القديم للحفاظ على قائمة القنوات المسموحة دون تغيير)
export const exportBalayageController = requireAuth(
  requirePermission("debits.exportBalayage", async (input, session) =>
    withValidation(exportNewCustomersSchema, (validInput) =>
      debitsService.exportNewCustomersFile(validInput, session)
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

// تقسيم قسط — debits.split (المالك دائمًا)
export const splitInstallmentController = requireAuth(
  requirePermission("debits.split", async (input, session) =>
    withValidation(splitInstallmentSchema, (validInput) =>
      debitsService.splitInstallment(validInput, session)
    )(input)
  )
);

// إلغاء تقسيم — نفس صلاحية التقسيم debits.split
export const unsplitInstallmentController = requireAuth(
  requirePermission("debits.split", async (input, session) =>
    withValidation(unsplitInstallmentSchema, (validInput) =>
      debitsService.unsplitInstallment(validInput, session)
    )(input)
  )
);
