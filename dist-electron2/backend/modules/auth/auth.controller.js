"use strict";
// backend/modules/auth/auth.controller.ts
// تركيب سلسلة الـ middleware حول auth service.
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
exports.refreshPermissionsController = exports.logoutController = exports.loginController = exports.setupInitialController = exports.isInitializedController = void 0;
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const auth_schema_1 = require("./auth.schema");
const authService = __importStar(require("./auth.service"));
// isInitialized — متاح بدون مصادقة (أول إقلاع)
const isInitializedController = async (_input) => (0, ipcValidate_1.withValidation)(
// لا schema — لا مدخلات
{ safeParse: () => ({ success: true, data: {} }) }, () => authService.isInitialized())({});
exports.isInitializedController = isInitializedController;
// setupInitial — متاح بدون مصادقة (أول إقلاع فقط)
const setupInitialController = async (input) => (0, ipcValidate_1.withValidation)(auth_schema_1.setupInitialSchema, (validInput) => authService.setupInitial(validInput))(input);
exports.setupInitialController = setupInitialController;
// login — متاح بدون مصادقة
const loginController = async (input) => (0, ipcValidate_1.withValidation)(auth_schema_1.loginSchema, (validInput) => authService.login(validInput))(input);
exports.loginController = loginController;
// logout — يتطلب مصادقة
exports.logoutController = (0, ipcAuthGuard_1.requireAuth)(async (_input) => authService.logout());
// refreshPermissions — يتطلب مصادقة
exports.refreshPermissionsController = (0, ipcAuthGuard_1.requireAuth)(async (_input, session) => authService.refreshPermissions(session));
