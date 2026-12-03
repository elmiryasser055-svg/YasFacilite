"use strict";
// backend/modules/customers/customers.ipc.ts
// تسجيل قنوات IPC للزبائن.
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
exports.registerCustomersIpcHandlers = registerCustomersIpcHandlers;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const controller = __importStar(require("./customers.controller"));
function registerCustomersIpcHandlers() {
    electron_1.ipcMain.handle("customers:create", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("customers:create", controller.createCustomerController)(input));
    electron_1.ipcMain.handle("customers:update", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("customers:update", controller.updateCustomerController)(input));
    electron_1.ipcMain.handle("customers:delete", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("customers:delete", controller.deleteCustomerController)(input));
    electron_1.ipcMain.handle("customers:search", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("customers:search", controller.searchCustomersController)(input));
    electron_1.ipcMain.handle("customers:get", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("customers:get", controller.getCustomerController)(input));
}
