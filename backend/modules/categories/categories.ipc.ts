
import { ipcMain } from "electron";
import type { IpcMainInvokeEvent } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "./categories.controller";

// القنوات نصيًا لتطابق types/ipc.ts
const CHANNELS = {
  LIST: "categories:list",
  CREATE: "categories:create",
  UPDATE: "categories:update",
  DELETE: "categories:delete",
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

export function registerCategoriesIpcHandlers(): void {
  ipcMain.handle(CHANNELS.LIST, wrap(CHANNELS.LIST, listCategories));
  ipcMain.handle(CHANNELS.CREATE, wrap(CHANNELS.CREATE, createCategory));
  ipcMain.handle(CHANNELS.UPDATE, wrap(CHANNELS.UPDATE, updateCategory));
  ipcMain.handle(CHANNELS.DELETE, wrap(CHANNELS.DELETE, deleteCategory));
}