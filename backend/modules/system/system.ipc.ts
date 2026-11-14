// backend/modules/system/system.ipc.ts
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import { getSetting, setSetting } from "../settings/settings.service";

export function registerSystemIpcHandlers() {
  // getMode — دائمًا standalone في v1.0
  ipcMain.handle("system:getMode", () =>
    withErrorHandling("system:getMode", async (_input?: unknown) => ({ mode: "standalone" }))(null)
  );

  // getLanguage
  ipcMain.handle("system:getLanguage", () =>
    withErrorHandling("system:getLanguage", async (_input?: unknown) => {
      const lang = await getSetting("language");
      return { language: lang === "fr" ? "fr" : "ar" };
    })(null)
  );

  // setLanguage
  ipcMain.handle("system:setLanguage", (_e, input) =>
    withErrorHandling("system:setLanguage", async (rawInput: any) => {
      const lang = rawInput.language === "fr" ? "fr" : "ar";
      await setSetting("language", lang);
      return { language: lang };
    })(input)
  );

  // getTheme
  ipcMain.handle("system:getTheme", () =>
    withErrorHandling("system:getTheme", async (_input?: unknown) => {
      const theme = await getSetting("theme");
      return { theme: theme === "dark" ? "dark" : "light" };
    })(null)
  );

  // setTheme
  ipcMain.handle("system:setTheme", (_e, input) =>
    withErrorHandling("system:setTheme", async (rawInput: any) => {
      const theme = rawInput.theme === "dark" ? "dark" : "light";
      await setSetting("theme", theme);
      return { theme };
    })(input)
  );
}

