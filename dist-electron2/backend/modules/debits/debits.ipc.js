"use strict";
// backend/modules/debits/debits.ipc.ts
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
exports.registerDebitsIpcHandlers = registerDebitsIpcHandlers;
const electron_1 = require("electron");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
const controller = __importStar(require("./debits.controller"));
function registerDebitsIpcHandlers() {
    // شاشة اقتطاعات الشهر
    electron_1.ipcMain.handle("debits:getMonthly", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:getMonthly", controller.getMonthlyController)(input));
    // تصدير ETAT BALAYAGE
    electron_1.ipcMain.handle("debits:exportBalayage", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:exportBalayage", controller.exportBalayageController)(input));
    // استيراد RETOUR
    electron_1.ipcMain.handle("debits:importRetour", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:importRetour", controller.importRetourController)(input));
    // تحديث حالة قسط
    electron_1.ipcMain.handle("debits:updateStatus", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:updateStatus", controller.updateStatusController)(input));
    // تقسيم قسط إلى أجزاء متساوية — كل جزء بسطر مستقل في ETAT BALAYAGE
    electron_1.ipcMain.handle("debits:splitInstallment", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:splitInstallment", controller.splitInstallmentController)(input));
    // إلغاء التقسيم واستعادة القسط الأصلي (قبل اقتطاع أي جزء)
    electron_1.ipcMain.handle("debits:unsplitInstallment", (_e, input) => (0, ipcErrorHandler_1.withErrorHandling)("debits:unsplitInstallment", controller.unsplitInstallmentController)(input));
    // فتح حوار اختيار ملف RETOUR — يُرجع المسار الحقيقي للملف.
    // ضروري لأن importRetour يقرأ من القرص مباشرةً، ولا يمكن للـ renderer
    // (sandbox) إنتاج مسار حقيقي. نفس النمط الذي يستعمله exportBalayage
    // مع dialog.showSaveDialog.
    electron_1.ipcMain.handle("dialog:openRetourFile", () => (0, ipcErrorHandler_1.withErrorHandling)("dialog:openRetourFile", async () => {
        const result = await electron_1.dialog.showOpenDialog({
            title: "اختيار ملف RETOUR",
            properties: ["openFile"],
            filters: [
                { name: "Texte RETOUR", extensions: ["txt"] },
                { name: "Tous les fichiers", extensions: ["*"] },
            ],
        });
        if (result.canceled || result.filePaths.length === 0) {
            return { filePath: null };
        }
        return { filePath: result.filePaths[0] };
    })(null));
}
