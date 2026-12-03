"use strict";
// backend/modules/licensing/licensing.ipc.ts
//
// ⚠️ إصلاح حرج عن النسخة السابقة:
//   قبلًا كان هذا الموديول هو الوحيد الذي يتجاوز withErrorHandling ويُرجع
//   { ok: true } | { ok: false, error } خامًا مباشرةً، بينما كل الموديولات الأخرى
//   تُلفّ نتائجها في IpcResult<T> عبر withErrorHandling. هذا التفاوت سبّب في
//   الـ renderer: unwrap() ترجع result.data = undefined، ثم result.ok ينفجر
//   في LicenseGate: "Cannot read properties of undefined (reading 'ok')".
//
//   الآن نتبع نفس النمط: every handler يُلفّ بـ withErrorHandling فيُرجع
//   IpcResult<T> متّسقًا مع كل بقية القنوات.
//
// ملاحظة حول withValidation: ترجع دالة توقيعها (rawInput: unknown) => Promise<TOutput>
// — مدخل واحد فقط. بينما ipcMain.handle يستدعي الـ handler دائمًا بالشكل (event, ...args)،
// فإذا مررت withValidation(...) مباشرة كـ handler، فإن `event` (كائن Electron الداخلي)
// هو الذي يصل لـ Zod كـ rawInput بدل البيانات الحقيقية، فيفشل safeParse دائمًا برسالة
// "بيانات مدخلة غير صالحة" بغض النظر عن صحة ما يرسله الـ renderer.
//
// الحل: نلفّ withValidation داخل withErrorHandling، ونمرر rawInput فقط لـ
// withValidation من داخل سهم (event, rawInput) => ... الذي يتجاهل event.
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerLicensingIpcHandlers = registerLicensingIpcHandlers;
const electron_1 = require("electron");
const licensing_schema_1 = require("./licensing.schema");
const licensing_controller_1 = require("./licensing.controller");
const ipcValidate_1 = require("../../middleware/ipcValidate");
const ipcErrorHandler_1 = require("../../middleware/ipcErrorHandler");
// طبقة validation (مدخل واحد: rawInput)
const validateActivateInput = (0, ipcValidate_1.withValidation)(licensing_schema_1.activateLicenseSchema, async (input) => {
    return (0, licensing_controller_1.activateLicense)(input);
});
function registerLicensingIpcHandlers() {
    // license:status — لا يحتاج validation (لا input). مع withErrorHandling
    // يُرجع IpcResult<LicenseStatus> متّسقًا مع بقية القنوات.
    electron_1.ipcMain.handle("license:status", () => (0, ipcErrorHandler_1.withErrorHandling)("license:status", async () => (0, licensing_controller_1.checkLicenseStatus)())(null));
    // license:activate — validation + error handling معًا.
    // (_event, rawInput) => ... يتجاهل event ويمرر rawInput فقط لـ validateActivateInput،
    // و withErrorHandling يلفّ النتيجة في IpcResult<ActivateLicenseData>.
    electron_1.ipcMain.handle("license:activate", (_event, rawInput) => (0, ipcErrorHandler_1.withErrorHandling)("license:activate", validateActivateInput)(rawInput));
}
