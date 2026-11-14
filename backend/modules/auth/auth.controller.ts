// backend/modules/auth/auth.controller.ts
// تركيب سلسلة الـ middleware حول auth service.

import { withValidation } from "../../middleware/ipcValidate";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { setupInitialSchema, loginSchema } from "./auth.schema";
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

