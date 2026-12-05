// frontend/electron/main.ts
// YasFacilite — نقطة دخول Electron main process.
// يهيّئ: DB + IPC handlers (من backend/modules) + نافذة الـ renderer.
//
// البناء: `tsc -p tsconfig.electron.json` → dist-electron/frontend/electron/main.js
// المسار النسبي من main.js إلى backend هو ../../backend (أي dist-electron/backend).

import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";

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
  const { loadEnv } = await import("../../backend/lib/env.js");
  loadEnv({
    DB_PATH: path.join(app.getPath("userData"), "app.sqlite"),
    NODE_ENV: process.env.NODE_ENV ?? "production",
    LOG_LEVEL: "info",
  });

  const { configureLogger } = await import("../../backend/lib/logger.js");
  configureLogger(app.getPath("logs"));

  const { configureOperatingMode } = await import(
    "../../backend/lib/operatingMode.js"
  );
  configureOperatingMode(app.getPath("userData"));

  const { initDatabase } = await import("../../backend/lib/db.js");
  // المسار من dist-electron/frontend/electron/ إلى drizzle/migrations على جذر repo:
  //   electron → frontend → dist-electron → root → drizzle/migrations
  // (3 صعودات + drizzle/migrations)
  initDatabase(path.join(__dirname_electron, "..", "..", "..", "drizzle", "migrations"));

  const { installIpcRegistry } = await import(
    "../../backend/lib/ipcRegistry.js"
  );
  installIpcRegistry();

  const { registerAllIpcHandlers } = await import(
    "../../backend/modules/registerAllIpcHandlers.js"
  );
  registerAllIpcHandlers();

  // مُجدوِل النسخ الاحتياطي التلقائي — يقرأ backup.schedule
  // (off / daily / weekly) وينشئ نسخة app-auto-* عند استحقاقها
  // حتى دون تسجيل دخول مستخدم.
  const { startBackupScheduler } = await import(
    "../../backend/modules/backup/backup.scheduler.js"
  );
  startBackupScheduler();
}

// ============================================================
// نافذة الـ renderer
// ============================================================
let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#00131f",
    title: "YasFacilite",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname_electron, "preload.js"),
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
  } else {
    // dist/ على جذر repo: من dist-electron/frontend/electron/ → 3 صعودات → dist
    mainWindow.loadFile(path.join(__dirname_electron, "..", "..", "..", "dist", "index.html"));
  }
}

// ============================================================
// app lifecycle
// ============================================================
app.whenReady().then(async () => {
  try {
    await initBackend();
  } catch (err) {
    console.error("[main] Backend init failed:", err);
  }
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
