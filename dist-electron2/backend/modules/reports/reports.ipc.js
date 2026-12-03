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
exports.registerReportsIpcHandlers = registerReportsIpcHandlers;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const service = __importStar(require("./reports.service"));
function registerReportsIpcHandlers() {
    // تقرير الأرباح السنوي — reports.profitView
    electron_1.ipcMain.handle("reports:getProfitReport", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getProfitReport", service.getProfitReportController)(input));
    // ملخص التحصيل الشهري (موسّع) — متاح لكل الأدوار
    electron_1.ipcMain.handle("reports:getMonthlySummary", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getMonthlySummary", service.getMonthlySummaryController)(input));
    // اتجاه 12 شهرًا — متاح لكل الأدوار
    electron_1.ipcMain.handle("reports:getYearTrend", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getYearTrend", service.getYearTrendController)(input));
    // المتأخرات وأعمارها — بلا مدخلات
    electron_1.ipcMain.handle("reports:getOutstanding", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getOutstanding", service.getOutstandingController)(input ?? {}));
    // زبائن الخطر — متاح لكل الأدوار
    electron_1.ipcMain.handle("reports:getRiskCustomers", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getRiskCustomers", service.getRiskCustomersController)(input));
    // الأجهزة الأكثر مبيعًا — التكلفة تُقصّ في الباكند لمن لا يملك costView
    electron_1.ipcMain.handle("reports:getTopProducts", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getTopProducts", service.getTopProductsController)(input));
    // الزبائن الأكثر شراءً — متاح لكل الأدوار
    electron_1.ipcMain.handle("reports:getTopCustomers", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("reports:getTopCustomers", service.getTopCustomersController)(input));
}
