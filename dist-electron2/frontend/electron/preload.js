"use strict";
// frontend/electron/preload.ts
// YasFacilite — جسر preload بين renderer و main process.
// يعرّض window.yasfacile.invoke(channel, args) للـ renderer.
//
// يجب أن يُحدّث preload.ts من الـ backend الفعلي (الذي يعرف كل الـ IPC channels
// المسجّلة عبر registerAllIpcHandlers). هذا الإصدار عام ويعمل مع أي قناة.
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// قائمة القنوات المسموح بها (whitelist). يجب أن تطابق IPC_CHANNELS في
// frontend/src/types/ipc.ts. التحقق من القناة قبل تمريرها يحمي من
// استدعاء قنوات غير مُسجّلة.
const ALLOWED_CHANNELS = [
    // auth
    "auth:isInitialized",
    "auth:setupInitial",
    "auth:login",
    "auth:logout",
    "auth:refreshPermissions",
    // customers
    "customers:create",
    "customers:update",
    "customers:delete",
    "customers:search",
    "customers:get",
    // products
    "products:create",
    "products:update",
    "products:delete",
    "products:search",
    "products:get",
    // contracts
    "contracts:createItem",
    "contracts:getByCustomer",
    "contracts:get",
    "contractItems:getByContract",
    "contractItems:delete",
    // debits
    "debits:getMonthly",
    "debits:exportBalayage",
    "debits:importRetour",
    "debits:updateStatus",
    "debits:splitInstallment",
    "debits:unsplitInstallment",
    // dialogs
    "dialog:openRetourFile",
    // payments
    "payments:create",
    "payments:getByCustomer",
    // reports
    "reports:getProfitReport",
    "reports:getMonthlySummary",
    // backup
    "backup:create",
    "backups:list",
    "backup:restore",
    // licensing
    "license:status",
    "license:activate",
    // settings
    "settings:get",
    "settings:getAll",
    "settings:set",
    // print
    "print:getPrelevementData",
    // system
    "system:getMode",
    "system:getLanguage",
    "system:setLanguage",
    "system:getTheme",
    "system:setTheme",
];
electron_1.contextBridge.exposeInMainWorld("yasfacile", {
    invoke: async (channel, ...args) => {
        if (!ALLOWED_CHANNELS.includes(channel)) {
            throw new Error(`IPC channel not allowed: ${channel}`);
        }
        return electron_1.ipcRenderer.invoke(channel, ...args);
    },
});
