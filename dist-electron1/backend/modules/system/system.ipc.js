"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSystemIpcHandlers = registerSystemIpcHandlers;
// backend/modules/system/system.ipc.ts
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const settings_service_1 = require("../settings/settings.service");
function registerSystemIpcHandlers() {
    // getMode — دائمًا standalone في v1.0
    electron_1.ipcMain.handle("system:getMode", () => (0, ipcErrorHandler_1.withErrorHandling)("system:getMode", async (_input) => ({ mode: "standalone" }))(null));
    // getLanguage
    electron_1.ipcMain.handle("system:getLanguage", () => (0, ipcErrorHandler_1.withErrorHandling)("system:getLanguage", async (_input) => {
        const lang = await (0, settings_service_1.getSetting)("language");
        return { language: lang === "fr" ? "fr" : "ar" };
    })(null));
    // setLanguage
    electron_1.ipcMain.handle("system:setLanguage", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("system:setLanguage", async (rawInput) => {
        const lang = rawInput.language === "fr" ? "fr" : "ar";
        await (0, settings_service_1.setSetting)("language", lang);
        return { language: lang };
    })(input));
    // getTheme
    electron_1.ipcMain.handle("system:getTheme", () => (0, ipcErrorHandler_1.withErrorHandling)("system:getTheme", async (_input) => {
        const theme = await (0, settings_service_1.getSetting)("theme");
        return { theme: theme === "dark" ? "dark" : "light" };
    })(null));
    // setTheme
    electron_1.ipcMain.handle("system:setTheme", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("system:setTheme", async (rawInput) => {
        const theme = rawInput.theme === "dark" ? "dark" : "light";
        await (0, settings_service_1.setSetting)("theme", theme);
        return { theme };
    })(input));
}
