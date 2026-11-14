// backend/lib/ipcRegistry.ts
import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { logger } from "./logger";

type AnyHandler = (
  event: IpcMainInvokeEvent | null,
  ...args: any[]
) => Promise<any> | any;

const registry = new Map<string, AnyHandler>();
let patched = false;

export function installIpcRegistry(): void {
  if (patched) return;
  const originalHandle = ipcMain.handle.bind(ipcMain);
  const originalRemove = ipcMain.removeHandler.bind(ipcMain);

  (ipcMain as any).handle = (channel: string, handler: AnyHandler) => {
    registry.set(channel, handler);
    logger.info(`[ipcRegistry] تسجيل قناة: ${channel}`);
    return originalHandle(channel, handler);
  };

  (ipcMain as any).removeHandler = (channel: string) => {
    registry.delete(channel);
    return originalRemove(channel);
  };

  patched = true;
}

export function getHandler(channel: string): AnyHandler | undefined {
  return registry.get(channel);
}

export function listChannels(): string[] {
  return Array.from(registry.keys());
}

export async function invokeAsHttp(
  channel: string,
  input: unknown
): Promise<unknown> {
  const handler = registry.get(channel);
  if (!handler) {
    throw new Error(`No handler registered for channel: ${channel}`);
  }
  return handler(null as never, input);
}

