"use strict";
// backend/modules/debits/debits.schema.ts
// Zod schemas للأقساط والدورة الشهرية.
Object.defineProperty(exports, "__esModule", { value: true });
exports.unsplitInstallmentSchema = exports.splitInstallmentSchema = exports.updateInstallmentStatusSchema = exports.importRetourSchema = exports.exportBalayageSchema = exports.getMonthlyDebitsSchema = void 0;
const zod_1 = require("zod");
// --- شاشة اقتطاعات الشهر ---
exports.getMonthlyDebitsSchema = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
    year: zod_1.z.number().int().min(2020).max(2099),
    jourPrel: zod_1.z.number().int().refine((v) => v === 10 || v === 30),
    page: zod_1.z.number().int().min(1).default(1),
    pageSize: zod_1.z.number().int().min(1).max(200).default(50),
});
// --- تصدير ETAT BALAYAGE ---
exports.exportBalayageSchema = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
    year: zod_1.z.number().int().min(2020).max(2099),
    jourPrel: zod_1.z.number().int().refine((v) => v === 10 || v === 30),
});
// --- استيراد RETOUR ---
exports.importRetourSchema = zod_1.z.object({
    filePath: zod_1.z.string().min(1, "مسار ملف RETOUR مطلوب."),
});
// --- تحديث حالة قسط ---
// ملاحظة: الحالة "split" (أصل مقسّم) لا تُضبط يدويًا — تُدار حصريًا
// عبر debits:splitInstallment / debits:unsplitInstallment.
exports.updateInstallmentStatusSchema = zod_1.z.object({
    installmentId: zod_1.z.number().int().positive(),
    status: zod_1.z.enum([
        "pending",
        "deducted",
        "rejected",
        "opposition",
        "account_closed",
        "manual_paid",
    ]),
});
// --- تقسيم قسط (split) ---
// القسط 8000 مع parts=4 → 4 أقساط × 2000 في نفس الشهر ونفس jourPrel،
// كل جزء بسطر مستقل في ETAT BALAYAGE ومرجع ملوّن "-1"، "-2"...
// الحد الأقصى 10 أجزاء — عمليًا لا معنى لتقسيم أكبر لملف بنكي شهري.
exports.splitInstallmentSchema = zod_1.z.object({
    installmentId: zod_1.z.number().int().positive(),
    parts: zod_1.z.number().int().min(2, "التقسيم لا يقل عن جزأين.").max(10, "التقسيم لا يزيد عن 10 أجزاء."),
});
// --- إلغاء تقسيم (unsplit) ---
// installmentId = معرّف الأصل (status="split") أو أيٍّ من أجزائه.
// متاح فقط قبل اقتطاع أي جزء (كل الأجزاء ما تزال pending).
exports.unsplitInstallmentSchema = zod_1.z.object({
    installmentId: zod_1.z.number().int().positive(),
});
