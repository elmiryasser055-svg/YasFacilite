// backend/modules/payments/payments.controller.ts
import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { createPaymentSchema, getPaymentsByCustomerSchema } from "./payments.schema";
import * as paymentsService from "./payments.service";

export const createPaymentController = requireAuth(
  requirePermission("payments.create", async (input, session) =>
    withValidation(createPaymentSchema, (validInput) =>
      paymentsService.createPayment(validInput, session)
    )(input)
  )
);

export const getByCustomerController = requireAuth(async (input, session) =>
  withValidation(getPaymentsByCustomerSchema, (validInput) =>
    paymentsService.getPaymentsByCustomer(validInput.customerId, session)
  )(input)
);

