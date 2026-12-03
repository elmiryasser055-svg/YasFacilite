"use strict";
// backend/modules/products/products.ipc.ts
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
exports.registerProductsIpcHandlers = registerProductsIpcHandlers;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const controller = __importStar(require("./products.controller"));
function registerProductsIpcHandlers() {
    electron_1.ipcMain.handle("products:create", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("products:create", controller.createProductController)(input));
    electron_1.ipcMain.handle("products:update", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("products:update", controller.updateProductController)(input));
    electron_1.ipcMain.handle("products:delete", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("products:delete", controller.deleteProductController)(input));
    electron_1.ipcMain.handle("products:search", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("products:search", controller.searchProductsController)(input));
    electron_1.ipcMain.handle("products:get", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("products:get", controller.getProductController)(input));
}
