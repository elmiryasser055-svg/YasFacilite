// backend/modules/licensing/licensing.controller.ts
//
// إصلاح عن النسخة السابقة:
//   قبلًا كان activateLicense يُرجع مباشرةً { ok: true } | { ok: false, error }
//   متجاوزًا withErrorHandling، فالنتيجة لم تكن ملفوفة في IpcResult<T>.
//   في الـ renderer كان ipcClient.licensing.activate يستعمل callUnwrapped (unwrap)
//   التي تفترض IpcResult، فكانت ترجع result.data = undefined، ثم result.ok في
//   LicenseGate ينفجر: "Cannot read properties of undefined (reading 'ok')".
//
//   الآن activateLicense تتبع نفس نمط بقية الـ controllers:
//     - النجاح: تُرجع بيانات (ActivateLicenseData) — withErrorHandling يلفّها
//       في { ok: true, data }.
//     - الفشل: تُلقي BusinessRuleError(مفتاح i18n) — withErrorHandling يلتقطها
//       ويرجع { ok: false, error: مفتاح i18n }.
//   فالـ renderer يستقبل IpcResult صحيحًا وunwrap يفكّه بأمان.
//
// إصلاحان قديمان محفوظان:
//   1) LICENSE_SERVER_URL كان يشير للجذر فقط بدون /api/license/activate،
//      فكان يضرب صفحة الـ Next.js الرئيسية (GET فقط) بدل الـ API route،
//      يرجع 405 كصفحة HTML، فيفشل res.json() ويظهر خطأ "يحتاج اتصال بالإنترنت"
//      حتى لو السيرفر شغّال فعليًا.
//   2) isDev كانت تقارن NODE_ENV بـ "dev"، لكن سكريبت التشغيل يضبطه على
//      "development" (راجع package.json: cross-env NODE_ENV=development) —
//      فكانت المقارنة تفشل دائمًا وتستخدم رابط الإنتاج حتى في وضع التطوير.

import { verifyLicense } from "../../lib/licenseCrypto";
import { getCurrentLicense, replaceLicense, touchLastSeen } from "./licensing.service";
import { getDeviceId } from "../../lib/deviceId";
import { BusinessRuleError } from "../../middleware/errors";
import type { ActivateLicenseInput } from "./licensing.schema";

const PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEARpZm+Xo/Ca9Hqc/HEpy1U3q6HtxS1SiiuQRg/wRkV+k=
-----END PUBLIC KEY-----`;

const isDev = process.env.NODE_ENV === "development";

// ⚠️ لازم يشير مباشرة لـ API route، مو للجذر
const LICENSE_SERVER_URL =
  "https://yascode-license-server.vercel.app/api/license/activate";

const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;

export type LicenseStatus =
  | { state: "NOT_ACTIVATED" }
  | { state: "ACTIVE"; clientName: string; expiresAt: string; daysLeft: number }
  | { state: "EXPIRED"; clientName: string; expiresAt: string }
  | { state: "TAMPERED" };

// بيانات النجاح المُعادة للـ renderer عند التفعيل.
// يُلفّها withErrorHandling في { ok: true, data: ActivateLicenseData }.
export interface ActivateLicenseData {
  clientName: string;
  expiresAt: string;
}

// مفاتيح i18n التي يرميها الـ controller عند الفشل.
// الـ renderer يحوّلها لرسالة عبر t("license.<key>").
// — مفتاح نصّي صريح أسهل للتشخيص من رسالة عربية مدمجة.
export const ACTIVATE_ERROR_KEYS = {
  MALFORMED: "license.keyMalformed",
  BAD_SIGNATURE: "license.keyInvalid",
  EXPIRED: "license.keyExpired",
  SERVER_UNREACHABLE: "license.serverUnreachable",
  SERVER_REJECTED: "license.serverRejected",
} as const;

/**
 * تفعيل ترخيص.
 *
 * @throws BusinessRuleError مع مفتاح i18n عند الفشل (صيغة/توقيع/انتهاء/سيرفر).
 * @returns ActivateLicenseData عند النجاح.
 */
export async function activateLicense(
  input: ActivateLicenseInput
): Promise<ActivateLicenseData> {
  // 1) تحقق محلي من التوقيع أولاً (سريع، ما يحتاج إنترنت)
  const result = verifyLicense(input.licenseKey, PUBLIC_KEY_PEM);
  if (!result.valid) {
    throw new BusinessRuleError(
      result.reason === "MALFORMED"
        ? ACTIVATE_ERROR_KEYS.MALFORMED
        : ACTIVATE_ERROR_KEYS.BAD_SIGNATURE
    );
  }

  const now = new Date();
  if (new Date(result.payload.expiresAt).getTime() < now.getTime()) {
    throw new BusinessRuleError(ACTIVATE_ERROR_KEYS.EXPIRED);
  }

  // 2) تحقق من السيرفر — هنا فقط نحتاج إنترنت، ومرة واحدة فقط عند التفعيل
  const deviceId = getDeviceId();
  let serverOk = false;
  try {
    const res = await fetch(LICENSE_SERVER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: input.licenseKey, deviceId }),
      signal: AbortSignal.timeout(15_000),
    });
    const serverResponse = (await res.json()) as { ok: boolean; error?: string };
    serverOk = serverResponse.ok === true;
    // للتشخيص في وضع التطوير — يساعد على تتبّع استجابة السيرفر.
    if (isDev) console.log("Server response:", serverResponse);
  } catch (err) {
    console.error("License server request failed:", err);
    throw new BusinessRuleError(ACTIVATE_ERROR_KEYS.SERVER_UNREACHABLE);
  }

  if (!serverOk) {
    throw new BusinessRuleError(ACTIVATE_ERROR_KEYS.SERVER_REJECTED);
  }

  // 3) بعد موافقة السيرفر، نثبّت الترخيص محليًا كالمعتاد
  replaceLicense({
    licenseKey: input.licenseKey,
    clientId: result.payload.clientId,
    clientName: result.payload.clientName,
    activatedAt: now.toISOString(),
    expiresAt: result.payload.expiresAt,
    lastSeenAt: now.toISOString(),
  });

  return {
    clientName: result.payload.clientName,
    expiresAt: result.payload.expiresAt,
  };
}

export function checkLicenseStatus(): LicenseStatus {
  const row = getCurrentLicense();
  if (!row) return { state: "NOT_ACTIVATED" };

  const now = new Date();
  const nowMs = now.getTime();
  const lastSeenMs = new Date(row.lastSeenAt).getTime();

  if (nowMs < lastSeenMs - CLOCK_TOLERANCE_MS) {
    return { state: "TAMPERED" };
  }

  touchLastSeen(row.id, now.toISOString());

  const expiresMs = new Date(row.expiresAt).getTime();
  if (nowMs > expiresMs) {
    return { state: "EXPIRED", clientName: row.clientName, expiresAt: row.expiresAt };
  }

  const daysLeft = Math.ceil((expiresMs - nowMs) / (24 * 60 * 60 * 1000));
  return { state: "ACTIVE", clientName: row.clientName, expiresAt: row.expiresAt, daysLeft };
}

export function assertLicenseActive(): void {
  const status = checkLicenseStatus();
  if (status.state !== "ACTIVE") {
    throw new Error("LICENSE_INACTIVE");
  }
}
