"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withErrorHandling = withErrorHandling;
// backend/middleware/ipcErrorHandler.ts
const logger_1 = require("../lib/logger");
const errors_1 = require("./errors");
const errors_2 = require("./errors");
const isDev = process.env.NODE_ENV === "development";
function withErrorHandling(channelName, handler) {
    return async (input) => {
        try {
            const data = await handler(input);
            return { ok: true, data };
        }
        catch (err) {
            if (err instanceof errors_2.AppError) {
                return { ok: false, error: err.message };
            }
            if (err instanceof errors_1.RateLimitError) {
                return { ok: false, error: err.message };
            }
            // في وضع التطوير: اعرض الخطأ الحقيقي للتشخيص
            const realError = err instanceof Error ? err.message : String(err);
            logger_1.logger.error(`خطأ غير متوقع في ${channelName}: ${realError}`, err);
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
