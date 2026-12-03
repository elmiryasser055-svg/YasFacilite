
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { Sparkles, Store, User, KeyRound, Hash, Layers } from "lucide-react";

import { ipcClient } from "../../lib/ipcClient";
import { useAuthStore } from "../../store/authStore";
import { padCcp } from "../../lib/date";
import { Button, Input, Label, FieldError, Card } from "../ui";
import {
  CategoriesSetupStep,
  type SetupCategoryDraft,
} from "../../../../src/components/setup/CategoriesSetupStep";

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

  // عرض صفحة الإعداد
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-2xl animate-fade-in-up">
        {/* شعار */}
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] text-white shadow-[var(--shadow-md)]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {t("auth.setupTitle")}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {t("auth.setupSubtitle")}
          </p>
        </div>

        <Card className="!p-7">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* المالك */}
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <User className="h-4 w-4" />
                {t("auth.setupTitle")}
              </h3>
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
                  <Label required>{t("auth.username")}</Label>
                  <Input
                    leftIcon={<KeyRound className="h-4 w-4" />}
                    placeholder="owner"
                    hasError={!!errors.username}
                    {...register("username")}
                  />
                  <FieldError error={errors.username?.message} />
                </div>
                <div>
                  <Label required>{t("auth.password")}</Label>
                  <Input
                    type="password"
                    leftIcon={<KeyRound className="h-4 w-4" />}
                    placeholder="••••••"
                    hasError={!!errors.password}
                    {...register("password")}
                  />
                  <FieldError error={errors.password?.message} />
                </div>
              </div>
            </div>

            <div className="h-px bg-[var(--border-light)]" />

            {/* المحل */}
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Store className="h-4 w-4" />
                {t("layout.store")}
              </h3>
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label required>{t("auth.storeCcp")}</Label>
                  <Input
                    leftIcon={<Hash className="h-4 w-4" />}
                    placeholder="0021002401"
                    maxLength={10}
                    hasError={!!errors.storeCcp}
                    {...register("storeCcp")}
                  />
                  <FieldError error={errors.storeCcp?.message} />
                </div>
                <div>
                  <Label required>{t("auth.storeCcpKey")}</Label>
                  <Input
                    leftIcon={<Hash className="h-4 w-4" />}
                    placeholder="74"
                    maxLength={2}
                    hasError={!!errors.storeCcpKey}
                    {...register("storeCcpKey")}
                  />
                  <FieldError error={errors.storeCcpKey?.message} />
                </div>
              </div>
            </div>

            <div className="h-px bg-[var(--border-light)]" />

            {/* فئات الاقتطاع — خطوة اختيارية: كل فئة اسم + حساب CCP
                خاص (بدون يوم اقتطاع). تُحفظ في قاعدة البيانات ضمن
                auth:setupInitial وتُدار لاحقًا من الإعدادات. */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Layers className="h-4 w-4" />
                {t("contracts.category")}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {t("contracts.categoryHint")}
              </p>
              <CategoriesSetupStep
                categories={categories}
                onChange={setCategories}
              />
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isSubmitting || setupComplete}
            >
              {t("auth.setupTitle")}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}