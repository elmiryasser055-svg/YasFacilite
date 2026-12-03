
import { ipcMain } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import {
  getCollectionStats,
  getCollectionTrend,
  getReceivablesByCustomer,
} from "./collection.controller";

// القنوات نصيًا لتطابق types/ipc.ts
const CHANNELS = {
  STATS: "reports:getCollectionStats",
  TREND: "reports:getCollectionTrend",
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
  ipcMain.handle(CHANNELS.STATS, wrap(CHANNELS.STATS, getCollectionStats));
  ipcMain.handle(CHANNELS.TREND, wrap(CHANNELS.TREND, getCollectionTrend));
  ipcMain.handle(
    CHANNELS.RECEIVABLES,
    wrap(CHANNELS.RECEIVABLES, getReceivablesByCustomer)
  );
}