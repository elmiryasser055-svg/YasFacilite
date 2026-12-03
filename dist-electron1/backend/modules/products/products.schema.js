"use strict";
// backend/modules/products/products.schema.ts
// Zod schemas للأجهزة الكهرومنزلية.
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchProductsSchema = exports.productIdSchema = exports.updateProductSchema = exports.createProductSchema = void 0;
const zod_1 = require("zod");
exports.createProductSchema = zod_1.z.object({
    name: zod_1.z.string().min(2, "اسم الجهاز مطلوب.").max(100),
    description: zod_1.z.string().max(500).optional(),
    costPrice: zod_1.z.number().min(0).optional(),
    suggestedPrice: zod_1.z.number().min(0).optional(),
    category: zod_1.z.string().max(50).optional(),
    serialNumber: zod_1.z.string().max(50).optional(),
});
exports.updateProductSchema = zod_1.z.object({
    id: zod_1.z.number().int().positive(),
    name: zod_1.z.string().min(2).max(100).optional(),
    description: zod_1.z.string().max(500).optional(),
    costPrice: zod_1.z.number().min(0).optional(),
    suggestedPrice: zod_1.z.number().min(0).optional(),
    category: zod_1.z.string().max(50).optional(),
    serialNumber: zod_1.z.string().max(50).optional(),
});
exports.productIdSchema = zod_1.z.object({ id: zod_1.z.number().int().positive() });
// .trim() يقصّ الفراغات الطرفية قبل الوصول للـ service — خط الدفاع الأول
// ضد خلل «مسافة في البحث ⇒ لا نتائج» (الدالة نفسها تطبّع النص أيضًا).
exports.searchProductsSchema = zod_1.z.object({
    query: zod_1.z.string().trim().max(100),
    page: zod_1.z.number().int().min(1).default(1),
    pageSize: zod_1.z.number().int().min(1).max(100).default(30),
});
