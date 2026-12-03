"use strict";
// backend/modules/reports/collection.ipc.ts
// يعمل مع التوقيع الحقيقي لـ withErrorHandling لديك:
//   withErrorHandling(channelName, handler) حيث handler: (input) => Promise<TOutput>
// الجسر wrap يفصل (event, input) القادمين من ipcMain.handle قبل التغليف.
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCollectionReportsIpc = registerCollectionReportsIpc;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const collection_controller_1 = require("./collection.controller");
// القنوات نصيًا لتطابق types/ipc.ts — استبدلها بثوابت IPC_CHANNELS لديك إن رغبت
const CHANNELS = {
    STATS: "reports:getCollectionStats",
    TREND: "reports:getCollectionTrend",
    OUTSTANDING: "reports:getOutstanding",
    RECEIVABLES: "reports:getReceivablesByCustomer",
    RISK: "reports:getRiskCustomers",
};
// جسر: يحوّل (event, input) القادمين من Electron إلى (input) فقط،
// ثم يلف النداء بـ withErrorHandling بتوقيعها الفعلي (channelName, handler)
function wrap(channel, handler) {
    return async (_event, input) => (0, ipcErrorHandler_1.withErrorHandling)(channel, async (i) => await handler(i))(input);
}
function registerCollectionReportsIpc() {
    electron_1.ipcMain.handle(CHANNELS.STATS, wrap(CHANNELS.STATS, collection_controller_1.getCollectionStats));
    electron_1.ipcMain.handle(CHANNELS.TREND, wrap(CHANNELS.TREND, collection_controller_1.getCollectionTrend));
    electron_1.ipcMain.handle(CHANNELS.OUTSTANDING, wrap(CHANNELS.OUTSTANDING, collection_controller_1.getOutstanding));
    electron_1.ipcMain.handle(CHANNELS.RECEIVABLES, wrap(CHANNELS.RECEIVABLES, collection_controller_1.getReceivablesByCustomer));
    electron_1.ipcMain.handle(CHANNELS.RISK, wrap(CHANNELS.RISK, collection_controller_1.getRiskCustomers));
}
