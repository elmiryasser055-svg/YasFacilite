import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { requirePermission } from "../../middleware/ipcAuthorize";
import * as service from "./settings.service";

export function registerSettingsIpcHandlers() {
  // get — requireAuth
  ipcMain.handle("settings:get", (_e, input) =>
    withErrorHandling("settings:get", requireAuth(async (input: any) =>
      service.getSetting(input.key)
    ))(input)
  );

  // getAll — requireAuth — نمرر الجلسة ليملأ الخدمة مفاتيح store.*
  // الناقصة من جدول stores (أول فتح للإعدادات بعد التسجيل الأولي).
  ipcMain.handle("settings:getAll", () =>
    withErrorHandling("settings:getAll", requireAuth(async (_input, session) =>
      service.getAllSettings(session)
    ))(null)
  );

  // set — requireAuth + requirePermission
  // requirePermission returns (input, session) => Promise<T>
  // requireAuth wraps it to (input) => Promise<T>
  // withErrorHandling wraps that to (input) => Promise<IpcResult<T>>
  // نمرر الجلسة ليزامن setSetting عمود المتجر المقابل في جدول stores.
  ipcMain.handle("settings:set", (_e, input) =>
    withErrorHandling(
      "settings:set",
      requireAuth(
        requirePermission("settings.update", async (input: any, session) =>
          service.setSetting(input.key, input.value, session)
        )
      )
    )(input)
  );
}