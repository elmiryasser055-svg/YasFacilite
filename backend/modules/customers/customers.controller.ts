// backend/modules/customers/customers.controller.ts
// تركيب سلسلة الـ middleware حول customers service.

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import {
  createCustomerSchema,
  updateCustomerSchema,
  customerIdSchema,
  deleteCustomerSchema,
  searchCustomersSchema,
} from "./customers.schema";
import * as customersService from "./customers.service";

// إنشاء — يتطلب customers.create
export const createCustomerController = requireAuth(
  requirePermission("customers.create", async (input, session) =>
    withValidation(createCustomerSchema, (validInput) =>
      customersService.createCustomer(validInput, session)
    )(input)
  )
);

// تعديل — يتطلب customers.update
export const updateCustomerController = requireAuth(
  requirePermission("customers.update", async (input, session) =>
    withValidation(updateCustomerSchema, (validInput) =>
      customersService.updateCustomer(validInput, session)
    )(input)
  )
);

// حذف (soft) — يتطلب customers.delete. deleteContracts اختياري:
// نافذة الحذف تسأل «هل تريد حذف عقوده أيضًا؟» وتمرر اختيار المستخدم.
export const deleteCustomerController = requireAuth(
  requirePermission("customers.delete", async (input, session) =>
    withValidation(deleteCustomerSchema, (validInput) =>
      customersService.deleteCustomer(
        validInput.id,
        session,
        validInput.deleteContracts
      )
    )(input)
  )
);

// بحث — متاح لكل الأدوار (requireAuth فقط)
export const searchCustomersController = requireAuth(async (input, session) =>
  withValidation(searchCustomersSchema, (validInput) =>
    customersService.searchCustomers(validInput, session)
  )(input)
);

// زبون واحد — متاح لكل الأدوار
export const getCustomerController = requireAuth(async (input, session) =>
  withValidation(customerIdSchema, (validInput) =>
    customersService.getCustomerById(validInput.id, session)
  )(input)
);
