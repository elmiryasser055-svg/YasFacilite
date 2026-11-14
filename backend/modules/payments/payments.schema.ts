// backend/modules/payments/payments.schema.ts
import { z } from "zod";

export const createPaymentSchema = z.object({
  customerId: z.number().int().positive(),
  contractItemId: z.number().int().positive().optional(),
  installmentId: z.number().int().positive().optional(),
  amount: z.number().positive("المبلغ مطلوب."),
  paymentMethod: z.enum(["cash", "check", "transfer", "other"]),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(500).optional(),
});

export const getPaymentsByCustomerSchema = z.object({
  customerId: z.number().int().positive(),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

