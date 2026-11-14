// frontend/src/lib/translateError.ts
// YasFacilite — ترجمة رسائل خطأ IPC (من الـ backend أو transport) لرسائل i18n.
//
// الـ backend يرمي AppError برسائل عربية ثابتة (انظر backend/middleware/errors.ts):
//   - UnauthorizedError  → "الرجاء تسجيل الدخول أولاً."
//   - ForbiddenError      → "لا تملك صلاحية القيام بهذه العملية."
//   - NotFoundError       → "العنصر المطلوب غير موجود."
//   - ValidationError     → "بيانات مدخلة غير صالحة."
//   - BusinessRuleError   → رسالة مخصّصة (قد تكون مفتاح i18n مثل "customers.ccpExists")
// و withErrorHandling يُرجع err.message في IpcResult.error.
//
// transport.ts يرمي TransportError برسائل مثل:
//   - "preload bridge غير متوفر..."  (خطأ اتصال حقيقي)
//   - "No handler registered..."    (قناة غير مسجّلة)
//
// الهدف: تحويل أي رسالة لما يقابلها في namespace errors.* أو رسالة مباشرة،
// مع تمييز errorKind حتى يستطيع المتصل اتخاذ قرار (مثلاً redirect لـ /login عند unauthorized).

import type { TFunction } from "i18next";

export type IpcErrorKind =
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "validation"
  | "network"
  | "license"
  | "unknown";

export interface TranslatedError {
  kind: IpcErrorKind;
  message: string;
}

// ============================================================
// خريطة رسائل الـ backend العربية الثابتة → مفتاح i18n
// ============================================================
// نطابق نص الرسالة العربية (التي يرميها AppError) لـ errorKind.
// هذا أقل هشًا من مقارنة نص i18n لأن رسائل الـ backend ثابتة في الكود.
const BACKEND_MSG_TO_KIND: Record<string, IpcErrorKind> = {
  "الرجاء تسجيل الدخول أولاً.": "unauthorized",
  "لا تملك صلاحية القيام بهذه العملية.": "forbidden",
  "العنصر المطلوب غير موجود.": "notFound",
  "بيانات مدخلة غير صالحة.": "validation",
};

// بادئات رسائل transport التي تدل على خطأ اتصال (preload/IPC bridge)
const NETWORK_HINTS = [
  "preload bridge",
  "No handler",
  "not registered",
  "not allowed",
  "connexion",
  "ECONNREFUSED",
  "timeout",
  "مهلة",
];

// بادئات مفاتيح الترخيص (يرميها licensing.controller كـ BusinessRuleError)
const LICENSE_PREFIXES = ["license."];

// ============================================================
// translateIpcError — يحوّل رسالة خطأ لرسالة i18n مناسبة
// ============================================================
export function translateIpcError(
  err: string | Error | null | undefined,
  t: TFunction
): TranslatedError {
  const raw = err instanceof Error ? err.message : err;
  const msg = (raw ?? "").trim();

  if (!msg) {
    return { kind: "unknown", message: t("errors.unknown") };
  }

  // 1) مفتاح i18n مباشر (مثل "customers.ccpExists" أو "license.keyExpired")
  if (msg.startsWith("license.") || msg.startsWith("errors.")) {
    const translated = t(msg as never);
    return {
      kind: msg.startsWith("license.") ? "license" : "unknown",
      message: translated ?? msg,
    };
  }

  // 2) رسائل الـ backend العربية الثابتة (AppError) → errorKind
  const kind = BACKEND_MSG_TO_KIND[msg];
  if (kind) {
    const keyMap: Record<IpcErrorKind, string> = {
      unauthorized: "errors.unauthorized",
      forbidden: "errors.forbidden",
      notFound: "errors.notFound",
      validation: "errors.unknown",
      network: "errors.network",
      license: "errors.unknown",
      unknown: "errors.unknown",
    };
    return { kind, message: t(keyMap[kind] as never) ?? msg };
  }

  // 3) BusinessRuleError برسالة مخصّصة (مثلاً "زبون بنفس CCP موجود بالفعل")
  //    — قد تكون مفتاح i18n أو نص عربي. نحاول t() كـ fallback.
  // 4) رسائل transport (preload/IPC bridge) → network
  if (NETWORK_HINTS.some((h) => msg.toLowerCase().includes(h.toLowerCase()))) {
    return { kind: "network", message: t("errors.network") };
  }

  // 5) رسالة عامة: أعد الرسالة كما هي (قد تكون نص عربي مفهوم أو خطأ dev تشخيصي)
  return { kind: "unknown", message: msg };
}

// ============================================================
// helper مبسّط: يرجع الرسالة فقط (للاستخدام السريع في toast)
// ============================================================
export function ipcErrorMessage(
  err: string | Error | null | undefined,
  t: TFunction
): string {
  return translateIpcError(err, t).message;
}

// ============================================================
// هل الخطأ unauthorized؟ (للاتخاذ قرار redirect لـ /login)
// ============================================================
// نطابق نفس marker المستعمل في ipcSessionGuard.ts (UNAUTHORIZED_MARKER).
// نكرّره هنا لتفادي circular import (translateError ← ipcSessionGuard ← authStore).
const UNAUTHORIZED_MARKER = "الرجاء تسجيل الدخول أولاً";

export function isUnauthorizedError(
  err: string | Error | null | undefined
): boolean {
  const raw = err instanceof Error ? err.message : err;
  const msg = (raw ?? "").trim();
  if (!msg) return false;
  return msg.includes(UNAUTHORIZED_MARKER);
}
