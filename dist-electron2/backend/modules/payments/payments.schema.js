"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPaymentsByCustomerSchema = exports.createPaymentSchema = void 0;
// backend/modules/payments/payments.schema.ts
const zod_1 = require("zod");
exports.createPaymentSchema = zod_1.z.object({
    customerId: zod_1.z.number().int().positive(),
    contractItemId: zod_1.z.number().int().positive().optional(),
    installmentId: zod_1.z.number().int().positive().optional(),
    amount: zod_1.z.number().positive("المبلغ مطلوب."),
    paymentMethod: zod_1.z.enum(["cash", "check", "transfer", "other"]),
    paymentDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: zod_1.z.string().max(500).optional(),
});
exports.getPaymentsByCustomerSchema = zod_1.z.object({
    customerId: zod_1.z.number().int().positive(),
});
