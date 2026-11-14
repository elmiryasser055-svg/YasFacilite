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

import { ipcMain } from "electron";
import { activateLicenseSchema } from "./licensing.schema";
import { activateLicense, checkLicenseStatus } from "./licensing.controller";
import { withValidation } from "../../middleware/ipcValidate";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";

// طبقة validation (مدخل واحد: rawInput)
const validateActivateInput = withValidation(activateLicenseSchema, async (input) => {
  return activateLicense(input);
});

export function registerLicensingIpcHandlers() {
  // license:status — لا يحتاج validation (لا input). مع withErrorHandling
  // يُرجع IpcResult<LicenseStatus> متّسقًا مع بقية القنوات.
  ipcMain.handle("license:status", () =>
    withErrorHandling("license:status", async () => checkLicenseStatus())(null)
  );

  // license:activate — validation + error handling معًا.
  // (_event, rawInput) => ... يتجاهل event ويمرر rawInput فقط لـ validateActivateInput،
  // و withErrorHandling يلفّ النتيجة في IpcResult<ActivateLicenseData>.
  ipcMain.handle("license:activate", (_event, rawInput) =>
    withErrorHandling("license:activate", validateActivateInput)(rawInput)
  );
}
