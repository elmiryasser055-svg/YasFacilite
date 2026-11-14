// backend/lib/deviceId.ts
// YasFacilite — بصمة الجهاز عبر node-machine-id، مُشفّرة SHA-256.

import { createHash } from "node:crypto";

// Cache للتجنّب من قراءة بصمة الجهاز في كل استدعاء.
let cachedDeviceId: string | null = null;

/**
 * يرجع بصمة الجهاز كـ hex string (SHA-256).
 * يستخدم node-machine-id lazily — التحميل فقط عند أول استدعاء.
 */
export function getDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId;

  try {
    // lazy require لتجنّب تحميل الوحدة في وضع test حيث قد لا تتوفر
    const { machineIdSync } = require("node-machine-id");
    const rawId = machineIdSync({ original: true });
    cachedDeviceId = createHash("sha256").update(rawId).digest("hex");
  } catch {
    // fallback: معرّف عشوائي ثابت للجلسة (في وضع test/dev بدون machine-id)
    cachedDeviceId = createHash("sha256").update("fallback-device-id").digest("hex");
  }

  return cachedDeviceId;
}

