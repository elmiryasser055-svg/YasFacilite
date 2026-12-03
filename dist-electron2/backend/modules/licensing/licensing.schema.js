"use strict";
// backend/modules/licensing/licensing.schema.ts
//
// بنفس نمط باقي الموديولات (مثل auth.schema.ts) — يُستخدم من طرف ipcValidate middleware.
Object.defineProperty(exports, "__esModule", { value: true });
exports.activateLicenseSchema = void 0;
const zod_1 = require("zod");
exports.activateLicenseSchema = zod_1.z.object({
    licenseKey: zod_1.z.string().trim().min(1, "مفتاح الترخيص مطلوب"),
});
