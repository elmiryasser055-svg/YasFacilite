// frontend/src/pages/PlaceholderPage.tsx
// YasFacilite — صفحة placeholder مؤقتة.
// تُستعمل للمسارات التي لم تُنفّذ بعد في الموجة F1 (customers, products, contracts...).
// كل صفحة تُستبدل بنسختها الكاملة في موجات F2-F7.

import { useTranslation } from "react-i18next";
import { Construction } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Card, Button } from "../components/ui";
import { useIpcQuery } from "../hooks";
import { ipcClient } from "../lib/ipcClient";

interface PlaceholderPageProps {
  /** مفتاح i18n للعنوان (تحت namespace مناسب) */
  titleKey: string;
  /** مفتاح i18n للوصف */
  descriptionKey?: string;
  /** اسم القناة IPC المرتبطة (للعرض التوضيحي فقط) */
  ipcChannel?: string;
  /** رقم الموجة التي ستُنفّذ فيها */
  wave?: string;
}

export function PlaceholderPage({
  titleKey,
  descriptionKey,
  ipcChannel,
  wave,
}: PlaceholderPageProps) {
  const { t } = useTranslation();

  // اختبار سريع للـ IPC bridge — يُظهر حالة الاتصال بـ system:getMode
  const { data, isLoading, error } = useIpcQuery("system:getMode", null as never, {
    cacheKey: "system:getMode",
  });

  return (
    <div className="space-y-5">
      <PageHeader title={t(titleKey)} description={descriptionKey ? t(descriptionKey) : undefined} />

      <Card className="border-dashed">
        <div className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="rounded-full bg-[var(--color-warning-100)] p-4 text-[var(--color-warning-600)]">
            <Construction className="h-8 w-8" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
              {t(titleKey)}
            </h3>
            <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">
              {wave
                ? `${wave}: ${t("common.loading")}`
                : t("common.noData")}
              {ipcChannel && (
                <span className="mt-2 block">
                  <code className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-xs">
                    {ipcChannel}
                  </code>
                </span>
              )}
            </p>
          </div>

          {/* فحص الـ IPC bridge */}
          <div className="rounded-xl bg-[var(--bg-hover)] px-4 py-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span
                className={
                  error
                    ? "h-2 w-2 rounded-full bg-[var(--color-danger-500)]"
                    : isLoading
                    ? "h-2 w-2 animate-pulse-soft rounded-full bg-[var(--color-warning-500)]"
                    : "h-2 w-2 rounded-full bg-[var(--color-success-500)]"
                }
              />
              <span>
                {error
                  ? t("errors.network")
                  : isLoading
                  ? t("common.loading")
                  : `${t("system.title")}: ${data?.mode ?? "—"}`}
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// صفحات placeholder جاهزة
// ============================================================
export function CustomersPage() {
  return (
    <PlaceholderPage
      titleKey="customers.title"
      descriptionKey="customers.search"
      ipcChannel="customers:search"
      wave="F2"
    />
  );
}

export function ProductsPage() {
  return (
    <PlaceholderPage
      titleKey="products.title"
      descriptionKey="products.search"
      ipcChannel="products:search"
      wave="F2"
    />
  );
}

export function ContractsPage() {
  return (
    <PlaceholderPage
      titleKey="contracts.title"
      ipcChannel="contracts:createItem"
      wave="F3"
    />
  );
}

export function DebitsPage() {
  return (
    <PlaceholderPage
      titleKey="debits.title"
      ipcChannel="debits:getMonthly"
      wave="F4"
    />
  );
}

export function PaymentsPage() {
  return (
    <PlaceholderPage
      titleKey="payments.title"
      ipcChannel="payments:create"
      wave="F5"
    />
  );
}

export function ReportsPage() {
  return (
    <PlaceholderPage
      titleKey="reports.title"
      ipcChannel="reports:getProfitReport"
      wave="F5"
    />
  );
}

export function BackupPage() {
  return (
    <PlaceholderPage
      titleKey="backup.title"
      ipcChannel="backup:create"
      wave="F6"
    />
  );
}

export function LicensePage() {
  return (
    <PlaceholderPage
      titleKey="license.title"
      ipcChannel="license:status"
      wave="F6"
    />
  );
}

export function SettingsPage() {
  return (
    <PlaceholderPage
      titleKey="settings.title"
      ipcChannel="settings:getAll"
      wave="F6"
    />
  );
}
