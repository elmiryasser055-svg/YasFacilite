"use strict";
// frontend/electron/main.ts
// YasFacilite — نقطة دخول Electron main process.
// يهيّئ: DB + IPC handlers (من backend/modules) + نافذة الـ renderer.
//
// البناء: `tsc -p tsconfig.electron.json` → dist-electron/frontend/electron/main.js
// المسار النسبي من main.js إلى backend هو ../../backend (أي dist-electron/backend).
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const node_path_1 = __importDefault(require("node:path"));
// CommonJS module: __dirname_electron متاح مباشرة.
// main.js يُجمّع إلى dist-electron/frontend/electron/main.js،
// فـ __dirname_electron = .../dist-electron/frontend/electron/
const __dirname_electron = __dirname;
// ============================================================
// تهيئة الـ backend (DB + IPC handlers)
// ============================================================
async function initBackend() {
    // الـ imports الديناميكية تضمن أن Electron جاهز قبل تحميل أي وحدة
    // تستعمل app.getPath().
    const { loadEnv } = await Promise.resolve().then(() => __importStar(require("../../backend/lib/env.js")));
    loadEnv({
        DB_PATH: node_path_1.default.join(electron_1.app.getPath("userData"), "app.sqlite"),
        NODE_ENV: process.env.NODE_ENV ?? "production",
        LOG_LEVEL: "info",
    });
    const { configureLogger } = await Promise.resolve().then(() => __importStar(require("../../backend/lib/logger.js")));
    configureLogger(electron_1.app.getPath("logs"));
    const { configureOperatingMode } = await Promise.resolve().then(() => __importStar(require("../../backend/lib/operatingMode.js")));
    configureOperatingMode(electron_1.app.getPath("userData"));
    const { initDatabase } = await Promise.resolve().then(() => __importStar(require("../../backend/lib/db.js")));
    // المسار من dist-electron/frontend/electron/ إلى drizzle/migrations على جذر repo:
    //   electron → frontend → dist-electron → root → drizzle/migrations
    // (3 صعودات + drizzle/migrations)
    initDatabase(node_path_1.default.join(__dirname_electron, "..", "..", "..", "drizzle", "migrations"));
    const { installIpcRegistry } = await Promise.resolve().then(() => __importStar(require("../../backend/lib/ipcRegistry.js")));
    installIpcRegistry();
    const { registerAllIpcHandlers } = await Promise.resolve().then(() => __importStar(require("../../backend/modules/registerAllIpcHandlers.js")));
    registerAllIpcHandlers();
}
// ============================================================
// نافذة الـ renderer
// ============================================================
let mainWindow = null;
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        backgroundColor: "#00131f",
        title: "YasFacilite",
        autoHideMenuBar: true,
        webPreferences: {
            preload: node_path_1.default.join(__dirname_electron, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
        },
    });
    // في dev: حمّل من Vite dev server. في prod: من ملف الـ build.
    const isDev = process.env.NODE_ENV === "development";
    if (isDev) {
        mainWindow.loadURL("http://localhost:5173");
        mainWindow.webContents.openDevTools({ mode: "detach" });
    }
    else {
        // dist/ على جذر repo: من dist-electron/frontend/electron/ → 3 صعودات → dist
        mainWindow.loadFile(node_path_1.default.join(__dirname_electron, "..", "..", "..", "dist", "index.html"));
    }
}
// ============================================================
// app lifecycle
// ============================================================
electron_1.app.whenReady().then(async () => {
    try {
        await initBackend();
    }
    catch (err) {
        console.error("[main] Backend init failed:", err);
    }
    createWindow();
    electron_1.app.on("activate", () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on("window-all-closed", () => {
    if (process.platform !== "darwin")
        electron_1.app.quit();
});
