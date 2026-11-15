// backend/lib/logger.ts
import fs from "node:fs";
import path from "node:path";

let logFilePath = path.join(process.cwd(), "logs", "app.log");
let initialized = false;

export function configureLogger(logDirectory: string) {
  logFilePath = path.join(logDirectory, "app.log");
  initialized = false;
}

function ensureLogFile() {
  if (initialized) return;
  fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
  initialized = true;
}

function write(level: string, message: string, meta?: unknown) {
  ensureLogFile();
  const line = `[${new Date().toISOString()}] [${level}] ${message}${
    meta ? " " + safeStringify(meta) : ""
  }\n`;
  fs.appendFileSync(logFilePath, line);
  // Also log to console in dev
  if (process.env.NODE_ENV === "development") {
    console.log(line.trim());
  }
}

function safeStringify(value: unknown): string {
  try {
    if (value instanceof Error) {
      return JSON.stringify({ message: value.message, stack: value.stack });
    }
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export const logger = {
  info: (m: string, meta?: unknown) => write("INFO", m, meta),
  warn: (m: string, meta?: unknown) => write("WARN", m, meta),
  error: (m: string, meta?: unknown) => write("ERROR", m, meta),
};

