// backend/modules/auth/auth.ipc.ts
// تسجيل قنوات IPC للمصادقة.

import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as controller from "./auth.controller";

export function registerAuthIpcHandlers() {
  // هل النظام مُهيّأ؟ (متاح بدون مصادقة — أول إقلاع)
  ipcMain.handle("auth:isInitialized", () =>
    withErrorHandling("auth:isInitialized", controller.isInitializedController)(null)
  );

  // الإعداد الأولي (إنشاء المالك + المحل)
  ipcMain.handle("auth:setupInitial", (_e, input) =>
    withErrorHandling("auth:setupInitial", controller.setupInitialController)(input)
  );

  // تسجيل الدخول
  ipcMain.handle("auth:login", (_e, input) =>
    withErrorHandling("auth:login", controller.loginController)(input)
  );

  // تسجيل الخروج
  ipcMain.handle("auth:logout", () =>
    withErrorHandling("auth:logout", controller.logoutController)(null)
  );

  // تحديث الصلاحيات
  ipcMain.handle("auth:refreshPermissions", () =>
    withErrorHandling(
      "auth:refreshPermissions",
      controller.refreshPermissionsController
    )(null)
  );
}

