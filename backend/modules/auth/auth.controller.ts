
import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import {
  setupInitialSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from "./auth.schema";
import * as authService from "./auth.service";

// isInitialized — متاح بدون مصادقة (أول إقلاع)
export const isInitializedController = async (_input?: unknown) =>
  withValidation(
    // لا schema — لا مدخلات
    { safeParse: () => ({ success: true, data: {} }) } as any,
    () => authService.isInitialized()
  )({});

// setupInitial — متاح بدون مصادقة (أول إقلاع فقط)
export const setupInitialController = async (input: unknown) =>
  withValidation(setupInitialSchema, (validInput) =>
    authService.setupInitial(validInput)
  )(input);

// login — متاح بدون مصادقة
export const loginController = async (input: unknown) =>
  withValidation(loginSchema, (validInput) =>
    authService.login(validInput)
  )(input);

// logout — يتطلب مصادقة
export const logoutController = requireAuth(async (_input?: unknown) =>
  authService.logout()
);

// refreshPermissions — يتطلب مصادقة
export const refreshPermissionsController = requireAuth(
  async (_input: unknown, session) => authService.refreshPermissions(session)
);

// session — بيانات المستخدم الحالي (تبويب الحساب) — يتطلب مصادقة
export const sessionController = requireAuth(async (_input: unknown, session) =>
  authService.getSessionUser(session)
);

// updateProfile — تعديل الاسم الكامل للمستخدم الحالي — يتطلب مصادقة
// (لا requirePermission: كل مستخدم يعدّل حسابه الخاص فقط)
export const updateProfileController = requireAuth(
  async (input: unknown, session) =>
    withValidation(updateProfileSchema, (validInput) =>
      authService.updateProfile(validInput, session)
    )(input)
);

// changePassword — تغيير كلمة المرور — يتطلب مصادقة
// (التحقق من كلمة المرور الحالية يجري داخل الخدمة)
export const changePasswordController = requireAuth(
  async (input: unknown, session) =>
    withValidation(changePasswordSchema, (validInput) =>
      authService.changePassword(validInput, session)
    )(input)
);