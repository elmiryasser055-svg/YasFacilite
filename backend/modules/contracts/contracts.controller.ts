// backend/modules/contracts/contracts.controller.ts

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import {
  createContractItemSchema,
  contractItemIdSchema,
  contractIdSchema,
  getByCustomerSchema,
} from "./contracts.schema";
import * as contractsService from "./contracts.service";

// إنشاء بند (يُنشئ العقد الأب تلقائيًا إذا لم يوجد)
export const createContractItemController = requireAuth(
  requirePermission("contracts.create", async (input, session) =>
    withValidation(createContractItemSchema, (validInput) =>
      contractsService.createContractItem(validInput, session)
    )(input)
  )
);

// عقود زبون
export const getByCustomerController = requireAuth(async (input, session) =>
  withValidation(getByCustomerSchema, (validInput) =>
    contractsService.getContractsByCustomer(validInput.customerId, session)
  )(input)
);

// عقد واحد
export const getContractController = requireAuth(async (input, session) =>
  withValidation(contractIdSchema, (validInput) =>
    contractsService.getContractById(validInput.id, session)
  )(input)
);

// بنود عقد
export const getItemsByContractController = requireAuth(async (input, session) =>
  withValidation(contractIdSchema, (validInput) =>
    contractsService.getItemsByContract(validInput.id, session)
  )(input)
);

// دفعات (أقساط) عقد — تُعرض في صفحة العقود عند اختيار زبون ثم عقد.
// رؤية لكل الأدوار (مثل بنود العقد) — لا تعديل هنا.
export const getInstallmentsByContractController = requireAuth(async (input, session) =>
  withValidation(contractIdSchema, (validInput) =>
    contractsService.getInstallmentsByContract(validInput.id, session)
  )(input)
);

// حذف بند
export const deleteContractItemController = requireAuth(
  requirePermission("contracts.delete", async (input, session) =>
    withValidation(contractItemIdSchema, (validInput) =>
      contractsService.deleteContractItem(validInput.id, session)
    )(input)
  )
);

// حذف عقد كامل (بنوده وأقساطه معه) — يتطلب contracts.delete نفس صلاحية حذف البند
export const deleteContractController = requireAuth(
  requirePermission("contracts.delete", async (input, session) =>
    withValidation(contractIdSchema, (validInput) =>
      contractsService.deleteContract(validInput.id, session)
    )(input)
  )
);

// توقيف اقتطاع عقد (رسالة توقيف الاقتطاع في صفحة الطباعة) —
// يتطلب contracts.update: يقلب حالة العقد والأقساط لكنه لا يحذف شيئًا
export const stopDeductionController = requireAuth(
  requirePermission("contracts.update", async (input, session) =>
    withValidation(contractIdSchema, (validInput) =>
      contractsService.stopContractDeduction(validInput.id, session)
    )(input)
  )
);
