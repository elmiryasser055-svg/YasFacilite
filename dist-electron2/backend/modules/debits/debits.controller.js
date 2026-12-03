"use strict";
// backend/modules/debits/debits.controller.ts
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.unsplitInstallmentController = exports.splitInstallmentController = exports.updateStatusController = exports.importRetourController = exports.exportBalayageController = exports.getMonthlyController = void 0;
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const debits_schema_1 = require("./debits.schema");
const debitsService = __importStar(require("./debits.service"));
// شاشة الأقساط — requireAuth فقط
exports.getMonthlyController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.getMonthlyDebitsSchema, (validInput) => debitsService.getMonthlyDebits(validInput, session))(input));
// تصدير BALAYAGE — debits.exportBalayage
exports.exportBalayageController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("debits.exportBalayage", async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.exportBalayageSchema, (validInput) => debitsService.exportBalayageFile(validInput, session))(input)));
// استيراد RETOUR — debits.importRetour
exports.importRetourController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("debits.importRetour", async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.importRetourSchema, (validInput) => debitsService.importRetourFile(validInput, session))(input)));
// تحديث حالة قسط — requireAuth (للمراجعة اليدوية)
exports.updateStatusController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.updateInstallmentStatusSchema, (validInput) => debitsService.updateInstallmentStatus(validInput.installmentId, validInput.status, session))(input));
// تقسيم قسط — debits.split (المالك دائمًا)
exports.splitInstallmentController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("debits.split", async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.splitInstallmentSchema, (validInput) => debitsService.splitInstallment(validInput, session))(input)));
// إلغاء تقسيم — نفس صلاحية التقسيم debits.split
exports.unsplitInstallmentController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("debits.split", async (input, session) => (0, ipcValidate_1.withValidation)(debits_schema_1.unsplitInstallmentSchema, (validInput) => debitsService.unsplitInstallment(validInput, session))(input)));
