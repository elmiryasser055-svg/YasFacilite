"use strict";
// backend/lib/env.ts
// لا يستورد electron أبداً — قابل للاستيراد في أي سياق Node.
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadEnv = loadEnv;
exports.getEnv = getEnv;
exports.resetEnvForTests = resetEnvForTests;
const zod_1 = require("zod");
const envSchema = zod_1.z.object({
    DB_PATH: zod_1.z.string().min(1, "DB_PATH مطلوب"),
    NODE_ENV: zod_1.z.enum(["development", "production", "test"]).default("production"),
    HTTP_PORT: zod_1.z.string().optional(),
    LOG_LEVEL: zod_1.z.enum(["info", "warn", "error"]).default("info"),
    LICENSING_SERVER_URL: zod_1.z.string().optional(),
});
let cachedEnv = null;
function loadEnv(overrides = {}) {
    if (cachedEnv)
        return cachedEnv;
    const result = envSchema.safeParse({
        DB_PATH: overrides.DB_PATH ?? process.env.DB_PATH,
        NODE_ENV: overrides.NODE_ENV ?? process.env.NODE_ENV,
        HTTP_PORT: overrides.HTTP_PORT ?? process.env.HTTP_PORT,
        LOG_LEVEL: overrides.LOG_LEVEL ?? process.env.LOG_LEVEL,
        LICENSING_SERVER_URL: overrides.LICENSING_SERVER_URL ?? process.env.LICENSING_SERVER_URL,
    });
    if (!result.success) {
        console.error("Invalid env:", result.error.format());
        throw new Error("Invalid environment configuration.");
    }
    cachedEnv = result.data;
    return cachedEnv;
}
function getEnv() {
    if (!cachedEnv)
        throw new Error("Env not loaded — call loadEnv() first.");
    return cachedEnv;
}
function resetEnvForTests() {
    cachedEnv = null;
}
