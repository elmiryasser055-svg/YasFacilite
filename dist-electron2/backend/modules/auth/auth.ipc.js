"use strict";
// backend/modules/auth/auth.ipc.ts
// تسجيل قنوات IPC للمصادقة.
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
exports.registerAuthIpcHandlers = registerAuthIpcHandlers;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const controller = __importStar(require("./auth.controller"));
function registerAuthIpcHandlers() {
    // هل النظام مُهيّأ؟ (متاح بدون مصادقة — أول إقلاع)
    electron_1.ipcMain.handle("auth:isInitialized", () => (0, ipcErrorHandler_1.withErrorHandling)("auth:isInitialized", controller.isInitializedController)(null));
    // الإعداد الأولي (إنشاء المالك + المحل)
    electron_1.ipcMain.handle("auth:setupInitial", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("auth:setupInitial", controller.setupInitialController)(input));
    // تسجيل الدخول
    electron_1.ipcMain.handle("auth:login", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("auth:login", controller.loginController)(input));
    // تسجيل الخروج
    electron_1.ipcMain.handle("auth:logout", () => (0, ipcErrorHandler_1.withErrorHandling)("auth:logout", controller.logoutController)(null));
    // تحديث الصلاحيات
    electron_1.ipcMain.handle("auth:refreshPermissions", () => (0, ipcErrorHandler_1.withErrorHandling)("auth:refreshPermissions", controller.refreshPermissionsController)(null));
}
