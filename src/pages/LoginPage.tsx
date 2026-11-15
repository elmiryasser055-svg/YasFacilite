// frontend/src/pages/LoginPage.tsx
// YasFacilite — صفحة تسجيل الدخول.
// تستعمل: auth:login → تحفظ الجلسة في authStore → redirect لـ /dashboard.

import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { User, KeyRound, Languages, Sun, Moon } from "lucide-react";

import { ipcClient } from "../lib/ipcClient";
import { useAuthStore } from "../store/authStore";
import { useUiStore } from "../store/uiStore";
import { useTheme } from "../hooks/useTheme";
import { changeLanguage } from "../i18n";
import { Button, Input, Label, FieldError, Card } from "../components/ui";
import type { LoginInput } from "../types";
import imageLogo from "../../public/assets/yasfacilite.png";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const language = useUiStore((s) => s.language);
  const { theme, toggle: toggleTheme } = useTheme();

  // الوجهة بعد تسجيل الدخول (إن أتينا من redirect بسبب auth gate)
  const from =
    (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    try {
      const result = await ipcClient.auth.login(values as LoginInput);
      setSession({
        token: result.token,
        userId: result.userId,
        role: result.role,
        permissions: result.permissions,
        storeId: result.storeId,
        storeName: result.storeName,
      });
      toast.success(t("auth.signedIn"));
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("auth.loginFailed");
      toast.error(msg);
    }
  };

  const toggleLang = () => {
    void changeLanguage(language === "ar" ? "fr" : "ar");
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center p-4"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-md animate-fade-in-up">
        {/* شعار */}
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <img
            src={imageLogo}
            alt={t("common.appName")}
            className="h-auto w-56 max-w-full select-none"
            draggable={false}
          />
          <p className="text-sm text-[var(--text-muted)]">
            {t("auth.welcomeBack")}
          </p>
        </div>

        <Card className="!p-7">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <Label required>{t("auth.username")}</Label>
              <Input
                leftIcon={<User className="h-4 w-4" />}
                placeholder={t("auth.username")}
                hasError={!!errors.username}
                autoComplete="username"
                {...register("username")}
              />
              <FieldError
                error={errors.username ? t("auth.username") : null}
              />
            </div>

            <div>
              <Label required>{t("auth.password")}</Label>
              <Input
                type="password"
                leftIcon={<KeyRound className="h-4 w-4" />}
                placeholder="••••••"
                hasError={!!errors.password}
                autoComplete="current-password"
                {...register("password")}
              />
              <FieldError
                error={errors.password ? t("auth.password") : null}
              />
            </div>

            <Button type="submit" fullWidth size="lg" isLoading={isSubmitting}>
              {t("auth.signIn")}
            </Button>
          </form>
        </Card>

        {/* تبديل اللغة + الثيم */}
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="yc-theme-toggle flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
          >
            <Languages className="h-4 w-4" />
            {language === "ar" ? "Français" : "العربية"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="yc-theme-toggle rounded-lg p-2"
            aria-label={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
            title={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}