"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureOperatingMode = configureOperatingMode;
exports.getOperatingMode = getOperatingMode;
exports.setOperatingMode = setOperatingMode;
// backend/lib/operatingMode.ts
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
let cachedConfigPath = null;
let cachedMode = null;
function configureOperatingMode(userDataDir) {
    cachedConfigPath = node_path_1.default.join(userDataDir, "operating-mode.json");
    cachedMode = null;
}
function getConfigPath() {
    return cachedConfigPath ?? node_path_1.default.join(process.cwd(), "logs", "operating-mode.json");
}
function getOperatingMode() {
    if (cachedMode)
        return cachedMode;
    try {
        const p = getConfigPath();
        if (!node_fs_1.default.existsSync(p)) {
            cachedMode = "standalone";
            return cachedMode;
        }
        const cfg = JSON.parse(node_fs_1.default.readFileSync(p, "utf-8"));
        cachedMode = (cfg.mode ?? "standalone");
        return cachedMode;
    }
    catch {
        cachedMode = "standalone";
        return cachedMode;
    }
}
function setOperatingMode(mode) {
    const p = getConfigPath();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(p), { recursive: true });
    node_fs_1.default.writeFileSync(p, JSON.stringify({ mode, updatedAt: new Date().toISOString() }, null, 2), "utf-8");
    cachedMode = mode;
}
