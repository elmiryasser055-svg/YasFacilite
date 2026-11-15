// frontend/src/pages/LicensePage.tsx
// YasFacilite — صفحة الترخيص (F6).
// عرض حالة الترخيص + تفعيل بمفتاح.
//
// قنوات IPC:
//   - license:status    → حالة الترخيص (4 حالات: NOT_ACTIVATED / ACTIVE / EXPIRED / TAMPERED)
//   - license:activate  → تفعيل بمفتاح (يتطلب إنترنت لمرة واحدة)
//
// ملاحظة: التفعيل يتحقق محليًا (توقيع Ed25519) ثم من السيرفر، ثم يثبّت محليًا.
// الاستخدام اليومي بعدها offline بالكامل.

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import {
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CalendarClock,
  Wifi,
  WifiOff,
  Sparkles,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Input,
  Label,
  FieldError,
  Card,
  CardContent,
} from "../components/ui";
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
} from "../hooks";
import { formatDate } from "../lib/format";
import type { LicenseStatus } from "../types";

// ============================================================
// نموذج التفعيل
// ============================================================
const activateSchema = z.object({
  licenseKey: z.string().trim().min(1, "license.keyRequired"),
});
type ActivateFormValues = z.infer<typeof activateSchema>;

// ============================================================
// Page
// ============================================================
export function LicensePage() {
  const { t } = useTranslation();

  // حالة الترخيص الحالية
  const { data: status, isLoading } = useIpcQuery(
    "license:status",
    null as never,
    { cacheKey: "license:status" }
  );

  // هل عرضت نموذج التفعيل؟ (يظهر تلقائيًا إن لم يُفعّل، أو يدويًا لإعادة التفعيل)
  const [showActivateForm, setShowActivateForm] = useState(false);

  useEffect(() => {
    if (status && (status.state === "NOT_ACTIVATED" || status.state === "EXPIRED")) {
      setShowActivateForm(true);
    }
  }, [status]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("license.title")}
        description={t("license.status")}
        icon={<ShieldCheck className="h-5 w-5" />}
      />

      {/* بطاقة الحالة */}
      {!isLoading && status && (
        <LicenseStatusCard
          status={status}
          onActivate={() => setShowActivateForm(true)}
        />
      )}

      {/* نموذج التفعيل */}
      {showActivateForm && status && (
        <ActivateLicenseCard
          currentStatus={status}
          onClose={() => {
            setShowActivateForm(false);
            invalidateIpcQueryPrefix("license:status");
          }}
        />
      )}

      {/* حالة تحميل */}
      {isLoading && (
        <Card>
          <CardContent>
            <div className="h-32 animate-pulse-soft rounded-xl bg-[var(--bg-hover)]" />
          </CardContent>
        </Card>
      )}

      {/* تلميح الاستخدام offline */}
      {!isLoading && status && status.state === "ACTIVE" && (
        <Card className="border-dashed">
          <CardContent>
            <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
              <WifiOff className="h-5 w-5 shrink-0 text-[var(--color-success-500)]" />
              <span>{t("license.offlineHint")}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// بطاقة حالة الترخيص
// ============================================================
function LicenseStatusCard({
  status,
  onActivate,
}: {
  status: LicenseStatus;
  onActivate: () => void;
}) {
  const { t } = useTranslation();

  if (status.state === "ACTIVE") {
    return (
      <Card>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-[var(--color-success-100)] p-3 text-[var(--color-success-600)]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <p className="text-lg font-bold text-[var(--color-primary-600)]">
                  {t("license.stateActive")}
                </p>
                <p className="text-sm text-[var(--text-muted)]">
                  {status.clientName}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <InfoLine
                icon={<CalendarClock className="h-4 w-4" />}
                label={t("license.expiresAt")}
                value={formatDate(status.expiresAt)}
              />
              <InfoLine
                icon={<Sparkles className="h-4 w-4" />}
                label={t("license.daysLeft")}
                value={`${status.daysLeft} ${daysLabel(status.daysLeft, t)}`}
                highlight={status.daysLeft <= 30}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (status.state === "EXPIRED") {
    return (
      <Card>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-[var(--color-warning-100)] p-3 text-[var(--color-warning-600)]">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <div>
                <p className="text-lg font-bold text-[var(--color-warning-600)]">
                  {t("license.stateExpired")}
                </p>
                <p className="text-sm text-[var(--text-muted)]">
                  {status.clientName}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <InfoLine
                icon={<CalendarClock className="h-4 w-4" />}
                label={t("license.expiresAt")}
                value={formatDate(status.expiresAt)}
              />
              <Button
                variant="warning"
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={onActivate}
              >
                {t("license.activate")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (status.state === "TAMPERED") {
    return (
      <Card className="border-[var(--color-danger-200)]">
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-[var(--color-danger-100)] p-3 text-[var(--color-danger-600)]">
                <XCircle className="h-7 w-7" />
              </div>
              <div>
                <p className="text-lg font-bold text-[var(--color-danger-600)]">
                  {t("license.stateTampered")}
                </p>
                <p className="text-sm text-[var(--text-muted)]">
                  {t("license.keyInvalid")}
                </p>
              </div>
            </div>
            <Button
              variant="danger"
              leftIcon={<KeyRound className="h-4 w-4" />}
              onClick={onActivate}
            >
              {t("license.activate")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // NOT_ACTIVATED
  return (
    <Card>
      <CardContent>
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="rounded-full bg-[var(--bg-hover)] p-4 text-[var(--text-muted)]">
            <KeyRound className="h-8 w-8" />
          </div>
          <div>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {t("license.stateNotActivated")}
            </p>
            <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">
              {t("license.activateKey")}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// بطاقة نموذج التفعيل
// ============================================================
function ActivateLicenseCard({
  currentStatus,
  onClose,
}: {
  currentStatus: LicenseStatus;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const activateMutation = useIpcMutation("license:activate", {
    onSuccess: (res) => {
      toast.success(t("license.activateSuccess"));
      onClose();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ActivateFormValues>({
    resolver: zodResolver(activateSchema),
    defaultValues: { licenseKey: "" },
  });

  // إعادة التفعيل؟ (إذا كان EXPIRED نعرض المفتاح السابق ضمن تلميح)
  const isReactivation = currentStatus.state === "EXPIRED" || currentStatus.state === "TAMPERED";

  return (
    <Card>
      <CardContent>
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--color-primary-600)]" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {isReactivation ? t("license.activate") : t("license.activateKey")}
          </h3>
        </div>

        <form
          onSubmit={handleSubmit((values) =>
            activateMutation.mutateAsync(values)
          )}
          className="space-y-4"
        >
          <div>
            <Label required>{t("license.licenseKey")}</Label>
            <Input
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="YASFAC-XXXX-XXXX-XXXX-XXXX"
              className="font-mono"
              hasError={!!errors.licenseKey}
              {...register("licenseKey")}
            />
            <FieldError
              error={errors.licenseKey ? t("license.keyRequired") : null}
            />
          </div>

          {/* تنبيه اتصال الإنترنت */}
          <div className="flex items-start gap-2 rounded-lg bg-[var(--color-warning-50)] p-3 text-xs text-[var(--text-secondary)]">
            <Wifi className="h-4 w-4 shrink-0 text-[var(--color-warning-600)]" />
            <span>{t("license.serverUnreachable")}</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              type="button"
              onClick={onClose}
              disabled={activateMutation.isLoading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              leftIcon={<KeyRound className="h-4 w-4" />}
              isLoading={activateMutation.isLoading}
              disabled={activateMutation.isLoading}
            >
              {t("license.activate")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Helpers
// ============================================================
function InfoLine({
  icon,
  label,
  value,
  highlight,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="text-[var(--text-muted)]">{icon}</div>
      <div className="flex flex-col">
        <span className="text-xs text-[var(--text-muted)]">{label}</span>
        <span
          className={
            "text-sm font-semibold " +
            (highlight
              ? "text-[var(--color-warning-600)]"
              : "text-[var(--text-primary)]")
          }
        >
          {value}
        </span>
      </div>
    </div>
  );
}

function translateError(
  err: string | Error,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : err;
  if (!msg) return t("errors.unknown");
  // مفاتيح i18n من الـ controller (license.keyMalformed/Invalid/Expired/server*)
  if (msg.startsWith("license.") || msg.startsWith("common.") || msg.startsWith("errors.")) {
    return t(msg as never) ?? msg;
  }
  return msg;
}

// تسمية "يوم/يومين/أيام" حسب العدد + اللغة
function daysLabel(
  days: number,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const isFr = t("license.daysLeft") === "Jours restants";
  if (isFr) {
    return days <= 1 ? "jour" : "jours";
  }
  if (days === 1) return "يوم";
  if (days === 2) return "يومين";
  if (days >= 3 && days <= 10) return "أيام";
  return "يوم";
}
