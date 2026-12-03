"use strict";
// backend/modules/contracts/contracts.controller.ts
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
exports.deleteContractItemController = exports.getItemsByContractController = exports.getContractController = exports.getByCustomerController = exports.createContractItemController = void 0;
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const contracts_schema_1 = require("./contracts.schema");
const contractsService = __importStar(require("./contracts.service"));
// إنشاء بند (يُنشئ العقد الأب تلقائيًا إذا لم يوجد)
exports.createContractItemController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("contracts.create", async (input, session) => (0, ipcValidate_1.withValidation)(contracts_schema_1.createContractItemSchema, (validInput) => contractsService.createContractItem(validInput, session))(input)));
// عقود زبون
exports.getByCustomerController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(contracts_schema_1.getByCustomerSchema, (validInput) => contractsService.getContractsByCustomer(validInput.customerId, session))(input));
// عقد واحد
exports.getContractController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(contracts_schema_1.contractIdSchema, (validInput) => contractsService.getContractById(validInput.id, session))(input));
// بنود عقد
exports.getItemsByContractController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(contracts_schema_1.contractIdSchema, (validInput) => contractsService.getItemsByContract(validInput.id, session))(input));
// حذف بند
exports.deleteContractItemController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("contracts.delete", async (input, session) => (0, ipcValidate_1.withValidation)(contracts_schema_1.contractItemIdSchema, (validInput) => contractsService.deleteContractItem(validInput.id, session))(input)));
