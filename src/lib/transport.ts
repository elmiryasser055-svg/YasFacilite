// frontend/src/lib/transport.ts
// YasFacilite — طبقة النقل بين الـ renderer و Electron preload.
//
// كل استدعاء IPC يمرّ عبر هنا. لا تُستدعى window.api.* مباشرة خارج هذا الملف.
// الفائدة: تبديل آلية النقل مستقبلاً (HTTP/WebSocket في وضع server) دون
// تعديل أي مكون، + معالجة موحّدة للنتيجة.

import type { IpcResult } from "../types";

// ============================================================
// شكل preload API
// ============================================================
// preload.ts يُعرّض window.yasfacile.invoke(channel, args).
// إذا غاب (وضع SSR/اختبار)، نرمي رسالة واضحة بدل crash صامت.

declare global {
  interface Window {
    yasfacile?: {
      invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    };
  }
}

// ============================================================
// خطأ موحّد للنقل
// ============================================================
export class TransportError extends Error {
  constructor(
    message: string,
    public readonly channel?: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "TransportError";
  }
}

// ============================================================
// invoke — الدالة الوحيدة للاتصال بـ backend
// ============================================================
// @param channel  اسم القناة (مثل "customers:search")
// @param input   المدخلات. إن لم تكن required، مرّر undefined.
// @returns       النتيجة كما هيّأها backend (IpcResult<T>).
//
// ملاحظة: لا نفكّ IpcResult هنا. الفكرة أن يستقبله المتصل ويقرر
// (مثلاً useIpcQuery يفكّه، بينما قد يريد المتصل inspection الـ error).

export async function invoke<C extends string>(
  channel: C,
  input?: unknown
): Promise<unknown> {
  const api = window.yasfacile;
  if (!api || typeof api.invoke !== "function") {
    throw new TransportError(
      "preload bridge غير متوفر. تأكد من تحميل Electron preload.",
      channel
    );
  }
  try {
    // ملاحظة: لا نمرر IPC event صراحةً — preload يهتم بذلك.
    // إن كان input = undefined نمرّر null لتجنّب تمرير وسائط فارغة.
    return await api.invoke(channel, input === undefined ? null : input);
  } catch (err) {
    // معظم الأخطاء هنا تكون من نوع "No handler registered" — نلفّها.
    throw new TransportError(
      err instanceof Error ? err.message : "خطأ غير متوقع في النقل.",
      channel,
      err
    );
  }
}

// ============================================================
// unwrap — يفكّ IpcResult ويرمي Error على ok:false
// ============================================================
// للاستخدام الداخلي في ipcClient. المتصل العادي يأخذ { ok, data/error } مباشرةً.

export function unwrap<T>(result: IpcResult<T>, channel?: string): T {
  if (result.ok) return result.data;
  throw new TransportError(result.error || "خطأ غير معروف.", channel);
}
