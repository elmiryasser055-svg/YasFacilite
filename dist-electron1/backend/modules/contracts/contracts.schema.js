"use strict";
// backend/modules/contracts/contracts.schema.ts
// Zod schemas للعقود وبنود العقد.
Object.defineProperty(exports, "__esModule", { value: true });
exports.getByCustomerSchema = exports.contractIdSchema = exports.contractItemIdSchema = exports.createContractItemSchema = void 0;
const zod_1 = require("zod");
// --- Create Contract Item (البند الكامل مع توليد الأقساط) ---
// هذا يُنشئ العقد الأب إذا لم يوجد + البند + كل الأقساط في transaction واحدة.
exports.createContractItemSchema = zod_1.z.object({
    customerId: zod_1.z.number().int().positive("الزبون مطلوب."),
    productId: zod_1.z.number().int().positive("المنتج مطلوب."),
    // خطة الأقساط
    sellingPrice: zod_1.z.number().positive("سعر البيع مطلوب."),
    amount: zod_1.z.number().positive("مبلغ القسط مطلوب."),
    nbrEcheance: zod_1.z.number().int().min(1, "عدد الأقساط مطلوب.").max(120),
    jourPrel: zod_1.z.number().int().refine((v) => v === 10 || v === 30, {
        message: "يوم الاقتطاع: 10 أو 30 فقط.",
    }),
    ddebut: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "DDebut بصيغة ISO (yyyy-mm-dd)."),
    notes: zod_1.z.string().max(500).optional(),
});
exports.contractItemIdSchema = zod_1.z.object({
    id: zod_1.z.number().int().positive(),
});
exports.contractIdSchema = zod_1.z.object({
    id: zod_1.z.number().int().positive(),
});
exports.getByCustomerSchema = zod_1.z.object({
    customerId: zod_1.z.number().int().positive(),
});
