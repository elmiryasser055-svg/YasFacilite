// backend/modules/reports/collection.ipc.ts
// بعد تنظيف القنوات الميتة (getCollectionStats / getCollectionTrend
// لم تستدعِهما الواجهة يومًا وحُذفت مع خدماتها وتخطيطها هنا)، بقي
// تسجيل قناة واحدة فقط تستهلكها الواجهة فعليًا.
import { ipcMain } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import { getReceivablesByCustomer } from "./collection.controller";

// القناة نصيًا لتطابق types/ipc.ts
const CHANNELS = {
  RECEIVABLES: "reports:getReceivablesByCustomer",
} as const;

// جسر: يحوّل (event, input) القادمين من Electron إلى (input) فقط،
// ثم يلف النداء بـ withErrorHandling بتوقيعها الفعلي
function wrap<TInput, TOutput>(
  channel: string,
  handler: (input: TInput) => TOutput | Promise<TOutput>
) {
  return async (_event: IpcMainInvokeEvent, input: TInput) =>
    withErrorHandling(channel, async (i: TInput) => await handler(i))(input);
}

export function registerCollectionReportsIpc(): void {
  ipcMain.handle(
    CHANNELS.RECEIVABLES,
    wrap(CHANNELS.RECEIVABLES, getReceivablesByCustomer)
  );
}
