// frontend/src/components/gates/LicenseGate.tsx
// YasFacilite — بوابة الترخيص.
// تتحقق: حالة الترخيص من الـ backend (license:status).
//   - ACTIVE: يمرر للأبناء.
//   - NOT_ACTIVATED: يعرض شاشة التفعيل (license:activate).
//   - EXPIRED / TAMPERED: يعرض شاشة خطأ مع زر إعادة التفعيل.

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { KeyRound, ShieldCheck, ShieldAlert, ShieldX, Wifi } from "lucide-react";

import { ipcClient } from "../../lib/ipcClient";
import { Button, Input, Label, FieldError, Card, Badge } from "../ui";
import { useUiStore } from "../../store/uiStore";
import { formatDate } from "../../lib/format";
import type { LicenseStatus } from "../../types";

// ============================================================
// Schema
// ============================================================
const activateSchema = z.object({
  licenseKey: z.string().trim().min(1, "key_required"),
});
type ActivateFormValues = z.infer<typeof activateSchema>;

// ============================================================
// Gate
// ============================================================
export function LicenseGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [checking, setChecking] = useState(true);

  const fetchStatus = async () => {
    setChecking(true);
    try {
      const result = await ipcClient.licensing.status();
      setStatus(result);
    } catch {
      // في وضع client (لا DB محلية) قد يفشل — نمرر للأبناء (LicenseGate معني بالـ standalone هنا).
      setStatus(null);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ActivateFormValues>({
    resolver: zodResolver(activateSchema),
    defaultValues: { licenseKey: "" },
  });

  const onActivate = async (values: ActivateFormValues) => {
    try {
      // ipcClient.licensing.activate يستعمل callUnwrapped:
      //   - النجاح: يُرجع ActivateLicenseData ({ clientName, expiresAt }).
      //   - الفشل:  يرمي TransportError مع message = مفتاح i18n من الـ backend
      //             (license.keyMalformed / keyInvalid / keyExpired /
      //              serverUnreachable / serverRejected) — نحوّله لرسالة.
      await ipcClient.licensing.activate({
        licenseKey: values.licenseKey.trim(),
      });
      toast.success(t("license.activateSuccess"));
      await fetchStatus();
    } catch (err) {
      // err.message يحوي مفتاح i18n من الـ backend، أو رسالة مباشرة.
      const key = err instanceof Error ? err.message : "";
      const msg =
        key === "license.keyRequired" ? t("license.keyRequired")
        : key === "license.keyMalformed" ? t("license.keyMalformed")
        : key === "license.keyInvalid" ? t("license.keyInvalid")
        : key === "license.keyExpired" ? t("license.keyExpired")
        : key === "license.serverUnreachable" ? t("license.serverUnreachable")
        : key === "license.serverRejected" ? t("license.serverRejected")
        : err instanceof Error ? err.message
        : t("license.activateFailed");
      toast.error(msg);
    }
  };

  // شاشة تحميل
  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse-soft text-[var(--text-muted)]">
          {t("common.loading")}
        </div>
      </div>
    );
  }

  // نشط — مرّر للأبناء
  if (status?.state === "ACTIVE") {
    return <>{children}</>;
  }

  // شاشة التفعيل (NOT_ACTIVATED) أو الخطأ (EXPIRED/TAMPERED)
  return (
    <div className="flex min-h-screen items-center justify-center p-4" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="w-full max-w-lg animate-fade-in-up">
        <Card className="!p-7">
          {/* الرأس */}
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            {status?.state === "EXPIRED" ? (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-warning-100)] text-[var(--color-warning-600)]">
                <ShieldAlert className="h-7 w-7" />
              </div>
            ) : status?.state === "TAMPERED" ? (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-danger-100)] text-[var(--color-danger-600)]">
                <ShieldX className="h-7 w-7" />
              </div>
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-primary-100)] text-[var(--color-primary-700)] dark:text-[var(--color-primary-500)]">
                <ShieldCheck className="h-7 w-7" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                {t("license.title")}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {status?.state === "EXPIRED" && t("license.stateExpired")}
                {status?.state === "TAMPERED" && t("license.stateTampered")}
                {(!status || status.state === "NOT_ACTIVATED") &&
                  t("license.stateNotActivated")}
              </p>
            </div>
            {status?.state === "EXPIRED" && (
              <Badge color="amber">
                {t("license.expiresAt")}: {formatDate(status.expiresAt)}
              </Badge>
            )}
          </div>

          {/* نموذج التفعيل */}
          <form onSubmit={handleSubmit(onActivate)} className="space-y-4">
            <div>
              <Label required>{t("license.licenseKey")}</Label>
              <Input
                leftIcon={<KeyRound className="h-4 w-4" />}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                hasError={!!errors.licenseKey}
                {...register("licenseKey")}
              />
              <FieldError
                error={
                  errors.licenseKey
                    ? t("license.keyRequired")
                    : null
                }
              />
            </div>

            <Button type="submit" fullWidth size="lg" isLoading={isSubmitting}>
              {t("license.activate")}
            </Button>

            <p className="flex items-center justify-center gap-1 text-xs text-[var(--text-muted)]">
              <Wifi className="h-3 w-3" />
              {t("license.serverUnreachable")}.
            </p>
            <p className="text-center text-xs text-[var(--text-muted)]">
              {t("license.offlineHint")}
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
