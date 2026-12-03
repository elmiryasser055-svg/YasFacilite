"use strict";
// backend/modules/customers/customers.controller.ts
// تركيب سلسلة الـ middleware حول customers service.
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
exports.getCustomerController = exports.searchCustomersController = exports.deleteCustomerController = exports.updateCustomerController = exports.createCustomerController = void 0;
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const customers_schema_1 = require("./customers.schema");
const customersService = __importStar(require("./customers.service"));
// إنشاء — يتطلب customers.create
exports.createCustomerController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("customers.create", async (input, session) => (0, ipcValidate_1.withValidation)(customers_schema_1.createCustomerSchema, (validInput) => customersService.createCustomer(validInput, session))(input)));
// تعديل — يتطلب customers.update
exports.updateCustomerController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("customers.update", async (input, session) => (0, ipcValidate_1.withValidation)(customers_schema_1.updateCustomerSchema, (validInput) => customersService.updateCustomer(validInput, session))(input)));
// حذف (soft) — يتطلب customers.delete
exports.deleteCustomerController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("customers.delete", async (input, session) => (0, ipcValidate_1.withValidation)(customers_schema_1.customerIdSchema, (validInput) => customersService.deleteCustomer(validInput.id, session))(input)));
// بحث — متاح لكل الأدوار (requireAuth فقط)
exports.searchCustomersController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(customers_schema_1.searchCustomersSchema, (validInput) => customersService.searchCustomers(validInput, session))(input));
// زبون واحد — متاح لكل الأدوار
exports.getCustomerController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(customers_schema_1.customerIdSchema, (validInput) => customersService.getCustomerById(validInput.id, session))(input));
