"use strict";
// backend/modules/print/print.schema.ts
// Zod schemas لوحدة الطباعة.
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrelevementDataSchema = void 0;
const zod_1 = require("zod");
// --- جلب بيانات نموذج DEMANDE DE PRELEVEMENT لبند عقد ---
// المدخل: contractItemId (البند الذي نطبع نموذج اقتطاعه).
exports.getPrelevementDataSchema = zod_1.z.object({
    contractItemId: zod_1.z.number().int().positive("معرّف البند مطلوب."),
});
