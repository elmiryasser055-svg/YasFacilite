"use strict";
// backend/modules/customers/customers.schema.ts
// Zod schemas للزبائن.
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchCustomersSchema = exports.customerIdSchema = exports.updateCustomerSchema = exports.createCustomerSchema = void 0;
const zod_1 = require("zod");
// --- Create ---
exports.createCustomerSchema = zod_1.z.object({
    firstName: zod_1.z.string().min(2, "الاسم مطلوب (حرفان على الأقل).").max(50),
    lastName: zod_1.z.string().min(2, "اللقب مطلوب (حرفان على الأقل).").max(50),
    ccp: zod_1.z
        .string()
        .min(1, "CCP مطلوب.")
        .max(10, "CCP: 10 أرقام كحد أقصى.")
        .regex(/^\d+$/, "CCP: أرقام فقط."),
    ccpKey: zod_1.z.string().min(1).max(2).regex(/^\d+$/, "مفتاح CCP: أرقام فقط."),
    phone: zod_1.z.string().max(20).optional(),
    address: zod_1.z.string().max(200).optional(),
    notes: zod_1.z.string().max(500).optional(),
});
// --- Update ---
exports.updateCustomerSchema = zod_1.z.object({
    id: zod_1.z.number().int().positive(),
    firstName: zod_1.z.string().min(2).max(50).optional(),
    lastName: zod_1.z.string().min(2).max(50).optional(),
    ccp: zod_1.z.string().min(1).max(10).regex(/^\d+$/).optional(),
    ccpKey: zod_1.z.string().min(1).max(2).regex(/^\d+$/).optional(),
    phone: zod_1.z.string().max(20).optional(),
    address: zod_1.z.string().max(200).optional(),
    notes: zod_1.z.string().max(500).optional(),
});
// --- ID lookup ---
exports.customerIdSchema = zod_1.z.object({ id: zod_1.z.number().int().positive() });
// --- Search ---
// .trim() يقصّ الفراغات الطرفية قبل الوصول للـ service — خط الدفاع الأول
// ضد خلل «مسافة في البحث ⇒ لا نتائج» (الدالة نفسها تطبّع النص أيضًا).
exports.searchCustomersSchema = zod_1.z.object({
    query: zod_1.z.string().trim().max(100),
    page: zod_1.z.number().int().min(1).default(1),
    pageSize: zod_1.z.number().int().min(1).max(100).default(30),
});
