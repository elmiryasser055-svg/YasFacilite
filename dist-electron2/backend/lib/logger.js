"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
exports.configureLogger = configureLogger;
// backend/lib/logger.ts
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
let logFilePath = node_path_1.default.join(process.cwd(), "logs", "app.log");
let initialized = false;
function configureLogger(logDirectory) {
    logFilePath = node_path_1.default.join(logDirectory, "app.log");
    initialized = false;
}
function ensureLogFile() {
    if (initialized)
        return;
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(logFilePath), { recursive: true });
    initialized = true;
}
function write(level, message, meta) {
    ensureLogFile();
    const line = `[${new Date().toISOString()}] [${level}] ${message}${meta ? " " + safeStringify(meta) : ""}\n`;
    node_fs_1.default.appendFileSync(logFilePath, line);
    // Also log to console in dev
    if (process.env.NODE_ENV === "development") {
        console.log(line.trim());
    }
}
function safeStringify(value) {
    try {
        if (value instanceof Error) {
            return JSON.stringify({ message: value.message, stack: value.stack });
        }
        return JSON.stringify(value);
    }
    catch {
        return String(value);
    }
}
exports.logger = {
    info: (m, meta) => write("INFO", m, meta),
    warn: (m, meta) => write("WARN", m, meta),
    error: (m, meta) => write("ERROR", m, meta),
};
