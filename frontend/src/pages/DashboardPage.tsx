// frontend/src/pages/DashboardPage.tsx
// YasFacilite — لوحة المؤشرات (نسخة F1 — تُكمل لاحقًا ببيانات فعلية من reports + debits).

import { useTranslation } from "react-i18next";
import {
  Users,
  FileText,
  CalendarClock,
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { StatCard, Card, CardHeader, CardContent } from "../components/ui";
import { useAuthStore } from "../store/authStore";
import { formatDzd } from "../lib/format";

export default function DashboardPage() {
  const { t } = useTranslation();
  const session = useAuthStore((s) => s.session);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${t("layout.dashboard")} — ${session?.storeName ?? ""}`}
        description={t("common.today")}
        icon={<TrendingUp className="h-5 w-5" />}
      />

      {/* بطاقات إحصائية — placeholder في F1، تُربط بـ reports:getMonthlySummary في الموجة F5 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("layout.customers")}
          value="—"
          icon={<Users className="h-6 w-6" />}
          accent="primary"
          hint={t("common.today")}
        />
        <StatCard
          label={t("layout.contracts")}
          value="—"
          icon={<FileText className="h-6 w-6" />}
          accent="accent"
          hint={t("common.thisMonth")}
        />
        <StatCard
          label={t("debits.status.deducted")}
          value={formatDzd(0)}
          icon={<CheckCircle2 className="h-6 w-6" />}
          accent="success"
          hint={t("common.thisMonth")}
        />
        <StatCard
          label={t("debits.status.pending")}
          value={formatDzd(0)}
          icon={<Clock className="h-6 w-6" />}
          accent="warning"
          hint={t("common.thisMonth")}
        />
      </div>

      {/* ملخص شهري — placeholder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={t("reports.monthlySummary")}
            description={t("common.thisMonth")}
          />
          <CardContent>
            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-hover)] p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[var(--color-success-100)] p-2 text-[var(--color-success-700)]">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm text-[var(--text-muted)]">
                    {t("reports.totalDeducted")}
                  </p>
                  <p className="text-lg font-bold text-[var(--text-primary)]">
                    {formatDzd(0)}
                  </p>
                </div>
              </div>
              <div className="text-end">
                <p className="text-sm text-[var(--text-muted)]">
                  {t("reports.totalPending")}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">0</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title={t("layout.payments")}
            description={t("common.thisMonth")}
          />
          <CardContent>
            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-hover)] p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[var(--color-accent-100)] p-2 text-[var(--color-accent-700)]">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm text-[var(--text-muted)]">
                    {t("payments.total")}
                  </p>
                  <p className="text-lg font-bold text-[var(--text-primary)]">
                    {formatDzd(0)}
                  </p>
                </div>
              </div>
              <div className="text-end">
                <p className="text-sm text-[var(--text-muted)]">
                  {t("debits.status.rejected")}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">0</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ملاحظة F1 */}
      <Card className="border-dashed">
        <div className="flex items-center gap-3 p-4 text-sm text-[var(--text-muted)]">
          <CalendarClock className="h-5 w-5" />
          <span>
            {t("layout.dashboard")} — F1: هيكل أساسي. تُربط الأرقام بـ{" "}
            <code className="rounded bg-[var(--bg-hover)] px-1">
              reports:getMonthlySummary
            </code>{" "}
            في الموجة F5.
          </span>
        </div>
      </Card>
    </div>
  );
}
