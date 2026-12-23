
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

  // استرجاع الجلسة المُذكَرة (تذكرني — مدى الحياة) — بدون مصادقة
  ipcMain.handle("auth:resume", (_e, input) =>
    withErrorHandling("auth:resume", controller.resumeController)(input)
  );

  // حالة «تذكرني» للجلسة الحالية (تبويب الحساب في الإعدادات)
  ipcMain.handle("auth:getRememberMe", () =>
    withErrorHandling("auth:getRememberMe", controller.getRememberMeController)(null)
  );

  // تفعيل/إلغاء «تذكرني» من الإعدادات
  ipcMain.handle("auth:setRememberMe", (_e, input) =>
    withErrorHandling("auth:setRememberMe", controller.setRememberMeController)(input)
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

  // بيانات المستخدم الحالي (تبويب الحساب)
  ipcMain.handle("auth:session", () =>
    withErrorHandling("auth:session", controller.sessionController)(null)
  );

  // تحديث الحساب (الاسم الكامل) — كل مستخدم يعدّل حسابه الخاص
  ipcMain.handle("auth:updateProfile", (_e, input) =>
    withErrorHandling("auth:updateProfile", controller.updateProfileController)(input)
  );

  // تغيير كلمة المرور — التحقق من الحالية يجري داخل الخدمة
  ipcMain.handle("auth:changePassword", (_e, input) =>
    withErrorHandling("auth:changePassword", controller.changePasswordController)(input)
  );
}