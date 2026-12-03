"use strict";
// backend/lib/licenseCrypto.ts
//
// نفس منطق التحقق الموجود عندك في backend/lib/licenseCrypto.ts بمشروع الـ POS.
// السيرفر يحتاج يتحقق من التوقيع أيضًا (وليس فقط الجهاز)، وإلا أي شخص يقدر يبعث
// طلب activate مزيّف بـ clientId عشوائي بدون امتلاك مفتاح حقيقي، ويحجز الـ clientId
// قبل الزبون الحقيقي (هجوم بسيط جدًا لو ما تحقّقناش من التوقيع هنا أيضًا).
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyLicense = verifyLicense;
const node_crypto_1 = __importDefault(require("node:crypto"));
function verifyLicense(licenseKey, publicKeyPem) {
    let signed;
    try {
        const json = Buffer.from(licenseKey, "base64url").toString("utf-8");
        signed = JSON.parse(json);
        if (!signed.payload || !signed.signature)
            throw new Error("shape");
    }
    catch {
        return { valid: false, reason: "MALFORMED" };
    }
    try {
        const publicKey = node_crypto_1.default.createPublicKey(publicKeyPem);
        const data = Buffer.from(JSON.stringify(signed.payload), "utf-8");
        const signatureBuf = Buffer.from(signed.signature, "base64");
        const ok = node_crypto_1.default.verify(null, data, publicKey, signatureBuf);
        return ok ? { valid: true, payload: signed.payload } : { valid: false, reason: "BAD_SIGNATURE" };
    }
    catch {
        return { valid: false, reason: "BAD_SIGNATURE" };
    }
}
