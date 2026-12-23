import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { motion, useAnimationControls } from "framer-motion";
import { User, KeyRound, Languages, Sun, Moon, Check } from "lucide-react";

import { ipcClient } from "../lib/ipcClient";
import { useAuthStore } from "../store/authStore";
import { useUiStore } from "../store/uiStore";
import { useTheme } from "../hooks/useTheme";
import { changeLanguage } from "../i18n";
import { cn } from "../lib/cn";
import { Button, Input, Label, FieldError, Card } from "../components/ui";
import { AppLogo } from "../components/ui/AppLogo";
import {
  fadeInUp,
  shakeVariants,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../lib/animations";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  // «تذكرني» — مدى الحياة: البقاء مسجّلاً الدخول عبر إقلاعات التطبيق
  rememberMe: z.boolean(),
});
type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const setRememberMePref = useAuthStore((s) => s.setRememberMe);
  // التفضيل المحفوظ — يحدّد الحالة الابتدائية لمربع «تذكرني»
  const rememberMePref = useAuthStore((s) => s.rememberMe);
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const { theme, toggle: toggleTheme } = useTheme();
  const reduced = usePrefersReducedMotion();
  const controls = useAnimationControls();

  // الوجهة بعد تسجيل الدخول (إن أتينا من redirect بسبب auth gate)
  // التقارير هي الصفحة الأولى للزبون — استُغني عن لوحة المؤشرات.
  const from =
    (location.state as { from?: string } | null)?.from ?? "/reports";

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
      rememberMe: rememberMePref,
    },
  });
  const remembered = watch("rememberMe");

  const onSubmit = async (values: LoginFormValues) => {
    try {
      const result = await ipcClient.auth.login({
        username: values.username,
        password: values.password,
        rememberMe: values.rememberMe,
      });
      setSession({
        token: result.token,
        userId: result.userId,
        role: result.role,
        permissions: result.permissions,
        storeId: result.storeId,
        storeName: result.storeName,
      });
      // حفظ التفضيل — يبقى مربع «تذكرني» بحالة اختيار الأخير في الدخول القادم
      setRememberMePref(values.rememberMe);
      toast.success(t("auth.signedIn"));
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("auth.loginFailed");
      toast.error(msg);
      // اهتزاز البطاقة عند فشل تسجيل الدخول (إلا لو يفضّل تقليل الحركة)
      if (!reduced) {
        void controls.start("shake");
      }
    }
  };

  const toggleLang = async () => {
    const next = language === "ar" ? "fr" : "ar";
    await changeLanguage(next);
    // 🔧 تحديث uiStore حتى يُحفظ الاختيار (localStorage) ويستقيم
    // اتجاه الواجهة dir — بدونه يبقى language قديمًا بعد التبديل.
    setLanguage(next);
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center p-4"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <motion.div
        variants={motionOrStatic(fadeInUp, reduced)}
        initial="hidden"
        animate="show"
        className="w-full max-w-md"
      >
        {/* شعار — slide-down بتأخير طفيف — يتبدّل تلقائيًا حسب الثيم
            (نسخة فاتحة/مظلمة عبر مكوّن AppLogo) */}
        <motion.div
          className="mb-6 flex flex-col items-center gap-3 text-center"
          initial={reduced ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0.01 } : { duration: 0.4, delay: 0.1 }}
        >
          <AppLogo
            variant="full"
            alt={t("common.appName")}
            className="w-56 max-w-full select-none"
            draggable={false}
          />
          <p className="text-sm text-[var(--text-muted)]">
            {t("auth.welcomeBack")}
          </p>
        </motion.div>

        {/* بطاقة تسجيل الدخول — مع shake عند الخطأ */}
        <motion.div
          animate={controls}
          variants={shakeVariants}
          initial="show"
        >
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

              {/* تذكرني — مدى الحياة: البقاء مسجّلاً الدخول عبر إقلاعات
                  التطبيق حتى تسجيل الخروج أو الإلغاء من الإعدادات.
                  مربع مخصص بحركة ناعمة (تكبير + تحوّل لوني) — يعمل في
                  RTL و LTR لأنه عناصر مرنة بلا اتجاه ثابت. */}
              <label
                className="group flex cursor-pointer select-none items-center gap-2.5 text-sm text-[var(--text-secondary)]"
                title={t("auth.rememberMeHint")}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  {...register("rememberMe")}
                />
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-200",
                    remembered
                      ? "border-[var(--color-primary-500)] bg-[var(--color-primary-500)] shadow-sm"
                      : "border-[var(--border-strong, var(--border-color))] bg-transparent group-hover:border-[var(--color-primary-500)]"
                  )}
                >
                  <Check
                    className={cn(
                      "h-3.5 w-3.5 text-white transition-all duration-200",
                      remembered
                        ? "scale-100 opacity-100"
                        : "scale-50 opacity-0"
                    )}
                    strokeWidth={3}
                  />
                </span>
                <span className="transition-colors group-hover:text-[var(--text-primary)]">
                  {t("auth.rememberMe")}
                </span>
              </label>

              <Button type="submit" fullWidth size="lg" isLoading={isSubmitting}>
                {t("auth.signIn")}
              </Button>
            </form>
          </Card>
        </motion.div>

        {/* تبديل اللغة + الثيم — ظهور تدريجي */}
        <motion.div
          className="mt-4 flex justify-center gap-2"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? { duration: 0.01 } : { duration: 0.3, delay: 0.3 }}
        >
          <motion.button
            type="button"
            onClick={toggleLang}
            whileTap={reduced ? undefined : { scale: 0.95 }}
            whileHover={reduced ? undefined : { scale: 1.05 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.15 }}
            className="yc-theme-toggle flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
          >
            <Languages className="h-4 w-4" />
            {language === "ar" ? "Français" : "العربية"}
          </motion.button>
          <motion.button
            type="button"
            onClick={toggleTheme}
            whileTap={reduced ? undefined : { scale: 0.95 }}
            whileHover={reduced ? undefined : { scale: 1.05 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.15 }}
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
          </motion.button>
        </motion.div>
      </motion.div>
    </div>
  );
}
