"use strict";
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
exports.getByCustomerController = exports.createPaymentController = void 0;
// backend/modules/payments/payments.controller.ts
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const payments_schema_1 = require("./payments.schema");
const paymentsService = __importStar(require("./payments.service"));
exports.createPaymentController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("payments.create", async (input, session) => (0, ipcValidate_1.withValidation)(payments_schema_1.createPaymentSchema, (validInput) => paymentsService.createPayment(validInput, session))(input)));
exports.getByCustomerController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(payments_schema_1.getPaymentsByCustomerSchema, (validInput) => paymentsService.getPaymentsByCustomer(validInput.customerId, session))(input));
