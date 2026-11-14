// backend/middleware/ipcErrorHandler.ts
import { logger } from "../lib/logger";
import { RateLimitError } from "./errors";
import { AppError } from "./errors";

export type IpcHandler<TInput, TOutput> = (input: TInput) => Promise<TOutput>;

const isDev = process.env.NODE_ENV === "development";

export function withErrorHandling<TInput, TOutput>(
  channelName: string,
  handler: IpcHandler<TInput, TOutput>
): IpcHandler<TInput, { ok: true; data: TOutput } | { ok: false; error: string }> {
  return async (input) => {
    try {
      const data = await handler(input);
      return { ok: true, data };
    } catch (err) {
      if (err instanceof AppError) {
        return { ok: false, error: err.message };
      }
      if (err instanceof RateLimitError) {
        return { ok: false, error: err.message };
      }
      // في وضع التطوير: اعرض الخطأ الحقيقي للتشخيص
      const realError = err instanceof Error ? err.message : String(err);
      logger.error(`خطأ غير متوقع في ${channelName}: ${realError}`, err);
      if (isDev) {
        return { ok: false, error: `[${channelName}] ${realError}` };
      }
      return {
        ok: false,
        error: "حدث خطأ غير متوقع، الرجاء المحاولة مرة أخرى.",
      };
    }
  };
}

