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
exports.registerSettingsIpcHandlers = registerSettingsIpcHandlers;
// backend/modules/settings/settings.ipc.ts
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const service = __importStar(require("./settings.service"));
function registerSettingsIpcHandlers() {
    // get — requireAuth
    electron_1.ipcMain.handle("settings:get", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("settings:get", (0, ipcAuthGuard_1.requireAuth)(async (input) => service.getSetting(input.key)))(input));
    // getAll — requireAuth
    electron_1.ipcMain.handle("settings:getAll", () => (0, ipcErrorHandler_1.withErrorHandling)("settings:getAll", (0, ipcAuthGuard_1.requireAuth)(async (_input) => service.getAllSettings()))(null));
    // set — requireAuth + requirePermission
    // requirePermission returns (input, session) => Promise<T>
    // requireAuth wraps it to (input) => Promise<T>
    // withErrorHandling wraps that to (input) => Promise<IpcResult<T>>
    electron_1.ipcMain.handle("settings:set", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("settings:set", (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("settings.update", async (input) => service.setSetting(input.key, input.value))))(input));
}
