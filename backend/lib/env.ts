// backend/lib/env.ts
// لا يستورد electron أبداً — قابل للاستيراد في أي سياق Node.

import { z } from "zod";

const envSchema = z.object({
  DB_PATH: z.string().min(1, "DB_PATH مطلوب"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("production"),
  HTTP_PORT: z.string().optional(),
  LOG_LEVEL: z.enum(["info", "warn", "error"]).default("info"),
  LICENSING_SERVER_URL: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;
let cachedEnv: Env | null = null;

export function loadEnv(overrides: Partial<Record<keyof Env, string>> = {}): Env {
  if (cachedEnv) return cachedEnv;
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

export function getEnv(): Env {
  if (!cachedEnv) throw new Error("Env not loaded — call loadEnv() first.");
  return cachedEnv;
}

export function resetEnvForTests() {
  cachedEnv = null;
}

