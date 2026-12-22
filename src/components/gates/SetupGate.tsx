
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Hash,
  Layers,
  Sparkles,
  Store,
  User,
} from "lucide-react";

import { ipcClient } from "../../lib/ipcClient";
import { useAuthStore } from "../../store/authStore";
import { padCcp } from "../../lib/date";
import { Button, Input, Label, FieldError, Card } from "../ui";
import {
  CategoriesSetupStep,
  type SetupCategoryDraft,
} from "../setup/CategoriesSetupStep";

// ============================================================
// Schema — مطابق لـ setupInitialSchema في backend
// ============================================================
const setupSchema = z.object({
  fullName: z.string().min(3).max(100),
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(6).max(100),
  storeName: z.string().min(2).max(100),
  storeCcp: z.string().length(10).regex(/^\d{10}$/),
  storeCcpKey: z.string().min(1).max(2).regex(/^\d+$/),
});

type SetupFormValues = z.infer<typeof setupSchema>;

// ============================================================
// ترويسة قسم مرقّمة — رقم متدرّج + أيقونة + عنوان + وصف
// ============================================================
function SectionHeader({
  step,
  icon,
  title,
  hint,
  badge,
}: {
  step: number;
  icon: React.ReactNode;
  title: string;
  hint: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] text-xs font-bold text-white shadow-[var(--shadow-sm)]">
          {step}
        </span>
        <div className="space-y-0.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span className="text-[var(--color-primary-500)]">{icon}</span>
            {title}
          </h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {hint}
          </p>
        </div>
      </div>
      {badge}
    </div>
  );
}

// ============================================================
// شريط الخطوات — 3 محطات قابلة للنقر للانتقال السلس للقسم
// ============================================================
const SETUP_SECTIONS = [
  { id: "setup-section-owner", key: "setupOwnerSection", icon: <User className="h-3 w-3" /> },
  { id: "setup-section-store", key: "setupStoreSection", icon: <Store className="h-3 w-3" /> },
  { id: "setup-section-categories", key: "setupCategoriesSection", icon: <Layers className="h-3 w-3" /> },
] as const;

function SetupStepper() {
  const { t } = useTranslation();
  function goTo(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  return (
    <nav
      aria-label={t("auth.setupTitle")}
      className="mb-5 flex items-center justify-between gap-1 rounded-xl border border-[var(--border-light)] bg-[var(--bg-hover)] p-2"
    >
      {SETUP_SECTIONS.map((s, i) => (
        <div key={s.id} className="flex flex-1 items-center gap-1">
          <button
            type="button"
            onClick={() => goTo(s.id)}
            className="group flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition-all hover:bg-[var(--color-primary-500)]/10 hover:text-[var(--color-primary-500)]"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-medium)] text-[10px] font-bold transition-colors group-hover:border-[var(--color-primary-500)] group-hover:bg-[var(--color-primary-500)] group-hover:text-white">
              {i + 1}
            </span>
            <span className="truncate">{t(`auth.${s.key}`)}</span>
          </button>
          {i < SETUP_SECTIONS.length - 1 && (
            <span
              aria-hidden
              className="hidden h-px w-3 shrink-0 bg-[var(--border-medium)] sm:block"
            />
          )}
        </div>
      ))}
    </nav>
  );
}

// ============================================================
// Gate
// ============================================================
export function SetupGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setInitialized = useAuthStore((s) => s.setInitialized);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  // فئات الاقتطاع المُدخلة في التسجيل الأولي (اختيارية) — تطابق
  // SetupCategoryDraft في CategoriesSetupStep وحقل categories
  // في setupInitialSchema (backend/modules/auth/auth.schema.ts)
  const [categories, setCategories] = useState<SetupCategoryDraft[]>([]);
  const [checking, setChecking] = useState(true);
  const [setupComplete, setSetupComplete] = useState(false);
  // إظهار/إخفاء كلمة المرور
  const [showPassword, setShowPassword] = useState(false);

  // فحص حالة التهيئة عند الإقلاع
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await ipcClient.auth.isInitialized();
        if (cancelled) return;
        setInitialized(result.isInitialized);
      } catch {
        if (cancelled) return;
        // فشل الفحص — نفترض غير مُهيّأ (نعرض صفحة الإعداد)
        setInitialized(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setInitialized]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      fullName: "",
      username: "",
      password: "",
      storeName: "",
      storeCcp: "",
      storeCcpKey: "",
    },
  });

  const onSubmit = async (values: SetupFormValues) => {
    // فئات الاقتطاع (اختيارية): الصفوف الفارغة كليًا تُتجاهل،
    // والصف ناقص التعبئة يُرفض برسالة واضحة قبل الإرسال
    // (التحقق النهائي في الـ backend — setupInitialSchema).
    const filled = categories.filter(
      (c) => c.name.trim() !== "" || c.ccpAccount.trim() !== ""
    );
    for (const c of filled) {
      if (c.name.trim() === "") {
        toast.error(t("settings.category.nameRequired"));
        return;
      }
      if (!/^\d{10}$/.test(c.ccpAccount.trim())) {
        toast.error(t("settings.category.ccpRequired"));
        return;
      }
    }

    try {
      const payload = {
        ...values,
        storeCcp: padCcp(values.storeCcp),
        // تُنشأ الفئات في قاعدة البيانات ضمن نفس عملية التسجيل
        categories: filled.map((c) => ({
          name: c.name.trim(),
          ccpAccount: padCcp(c.ccpAccount.trim()),
          ccpKey: c.ccpKey.trim() || undefined,
        })),
      };
      const result = await ipcClient.auth.setupInitial(payload);
      if (result.success) {
        setInitialized(true);
        setSetupComplete(true);
        toast.success(t("auth.setupComplete"));
        // إعادة توجيه لتسجيل الدخول بعد ثانية
        setTimeout(() => {
          navigate("/login", { replace: true });
        }, 1000);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("errors.unknown");
      toast.error(msg);
    }
  };

  // شاشة تحميل أثناء الفحص
  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse-soft text-[var(--text-muted)]">
          {t("common.loading")}
        </div>
      </div>
    );
  }

  // النظام مُهيّأ — مرّر للأبناء
  if (isInitialized) {
    return <>{children}</>;
  }

  // ══════════════════════════════════════════════════════════
  // شاشة النجاح — تُعرض بعد اكتمال الإعداد قبل التحويل للدخول
  // ══════════════════════════════════════════════════════════
  if (setupComplete) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="animate-fade-in-scale flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-[var(--border-light)] bg-[var(--bg-card)] p-10 text-center shadow-[var(--shadow-lg)]">
          <div className="animate-pulse-soft relative flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-success-500)]/15 text-[var(--color-success-500)]">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {t("auth.setupComplete")}
          </h1>
          <p className="animate-pulse-soft text-sm text-[var(--text-muted)]">
            {t("auth.setupSuccessHint")}
          </p>
        </div>
      </div>
    );
  }

  // عرض صفحة الإعداد
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-2xl animate-fade-in-up">
        {/* شعار */}
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] text-white shadow-[var(--shadow-md)]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {t("auth.setupTitle")}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {t("auth.setupSubtitle")}
          </p>
        </div>

        <Card className="!p-6 sm:!p-7">
          {/* شريط الخطوات — 3 أقسام قابلة للنقر */}
          <SetupStepper />

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* ── الخطوة 1: المالك ── */}
            <section
              id="setup-section-owner"
              className="scroll-mt-6 space-y-4"
            >
              <SectionHeader
                step={1}
                icon={<User className="h-4 w-4" />}
                title={t("auth.setupOwnerSection")}
                hint={t("auth.setupOwnerHint")}
              />
              <div>
                <Label required>{t("auth.fullName")}</Label>
                <Input
                  leftIcon={<User className="h-4 w-4" />}
                  placeholder={t("auth.fullName")}
                  hasError={!!errors.fullName}
                  {...register("fullName")}
                />
                <FieldError error={errors.fullName?.message} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label required hint={t("auth.usernameHint")}>
                    {t("auth.username")}
                  </Label>
                  <Input
                    leftIcon={<KeyRound className="h-4 w-4" />}
                    placeholder="owner"
                    dir="ltr"
                    autoComplete="username"
                    hasError={!!errors.username}
                    {...register("username")}
                  />
                  <FieldError error={errors.username?.message} />
                </div>
                <div>
                  <Label required hint={t("auth.passwordHint")}>
                    {t("auth.password")}
                  </Label>
                  {/* كلمة المرور: زر إظهار/إخفاء داخل الحقل */}
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      placeholder="••••••"
                      autoComplete="new-password"
                      hasError={!!errors.password}
                      className="pe-11"
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? t("auth.hidePassword")
                          : t("auth.showPassword")
                      }
                      className="absolute inset-y-0 end-0 flex items-center pe-3 text-[var(--text-muted)] transition-colors hover:text-[var(--color-primary-500)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <FieldError error={errors.password?.message} />
                </div>
              </div>
            </section>

            <div className="h-px bg-[var(--border-light)]" />

            {/* ── الخطوة 2: المحل ── */}
            <section
              id="setup-section-store"
              className="scroll-mt-6 space-y-4"
            >
              <SectionHeader
                step={2}
                icon={<Store className="h-4 w-4" />}
                title={t("auth.setupStoreSection")}
                hint={t("auth.setupStoreHint")}
              />
              <div>
                <Label required>{t("auth.storeName")}</Label>
                <Input
                  leftIcon={<Store className="h-4 w-4" />}
                  placeholder={t("auth.storeName")}
                  hasError={!!errors.storeName}
                  {...register("storeName")}
                />
                <FieldError error={errors.storeName?.message} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.6fr_0.8fr]">
                <div>
                  <Label required hint={t("auth.ccpHint")}>
                    {t("auth.storeCcp")}
                  </Label>
                  <Input
                    leftIcon={<Hash className="h-4 w-4" />}
                    placeholder="0021002401"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={10}
                    hasError={!!errors.storeCcp}
                    {...register("storeCcp")}
                  />
                  <FieldError error={errors.storeCcp?.message} />
                </div>
                <div>
                  <Label required hint={t("settings.category.ccpKeyHint")}>
                    {t("auth.storeCcpKey")}
                  </Label>
                  <Input
                    leftIcon={<Hash className="h-4 w-4" />}
                    placeholder="74"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={2}
                    hasError={!!errors.storeCcpKey}
                    {...register("storeCcpKey")}
                  />
                  <FieldError error={errors.storeCcpKey?.message} />
                </div>
              </div>
            </section>

            <div className="h-px bg-[var(--border-light)]" />

            {/* ── الخطوة 3: فئات الاقتطاع — اختيارية ── */}
            <section
              id="setup-section-categories"
              className="scroll-mt-6 space-y-3"
            >
              <SectionHeader
                step={3}
                icon={<Layers className="h-4 w-4" />}
                title={t("auth.setupCategoriesSection")}
                hint={t("auth.setupCategoriesHint")}
                badge={
                  categories.length > 0 ? (
                    <span className="shrink-0 rounded-full bg-[var(--color-primary-500)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary-500)]">
                      {t("auth.setupCategoriesCount", {
                        count: categories.length,
                      })}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-dashed border-[var(--border-medium)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      (اختياري)
                    </span>
                  )
                }
              />
              <CategoriesSetupStep
                categories={categories}
                onChange={setCategories}
              />
            </section>

            <Button
              type="submit"
              fullWidth
              size="lg"
              leftIcon={<Sparkles className="h-4 w-4" />}
              isLoading={isSubmitting || setupComplete}
            >
              {t("auth.setupSubmit")}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
