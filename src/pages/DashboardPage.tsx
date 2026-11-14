// frontend/src/pages/DashboardPage.tsx
// YasFacilite — لوحة المؤشرات (F5 — بيانات فعلية).
// يربط بـ:
//   - reports:getMonthlySummary (الشهر الحالي) → المقتطع/المعلّق/المرفوض
//   - reports:getProfitReport (السنة الحالية) → الإيراد/التكلفة/الربح (إذا توفرت صلاحية reports.profitView)
// الرؤية العامة لكل الأدوار؛ التكلفة تُعرض فقط لـ reports.costView.

import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Users,
  FileText,
  CalendarClock,
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  XCircle,
  Receipt,
  BarChart3,
} from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { StatCard, Card, CardHeader, CardContent, Button } from "../components/ui";
import { useAuthStore } from "../store/authStore";
import { useIpcQuery, useCan } from "../hooks";
import { formatDzd } from "../lib/format";

export default function DashboardPage() {
  const { t } = useTranslation();
  const session = useAuthStore((s) => s.session);

  // الصلاحيات
  const canProfitView = useCan("reports.profitView");
  const canCostView = useCan("reports.costView");

  // الشهر والسنة الحالية
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // الملخص الشهري (متاح للجميع)
  const { data: monthlySummary } = useIpcQuery(
    "reports:getMonthlySummary",
    { month: currentMonth, year: currentYear },
    { cacheKey: `dashboard:monthly:${currentYear}:${currentMonth}` }
  );

  // تقرير الأرباح (إذا توفرت الصلاحية) — للسنة الحالية
  const { data: profitReport } = useIpcQuery(
    "reports:getProfitReport",
    { year: currentYear },
    {
      cacheKey: `dashboard:profit:${currentYear}`,
      enabled: canProfitView,
    }
  );

  // تسمية الشهر الحالي
  const monthLabel = getMonthLabel(currentMonth, t);
  const greeting = getGreeting(now, t);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting}، ${session?.storeName ?? ""}`}
        description={`${t("common.today")}: ${monthLabel} ${currentYear}`}
        icon={<TrendingUp className="h-5 w-5" />}
      />

      {/* بطاقات إحصائية رئيسية — ملخص الشهر الحالي */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("reports.totalDeducted")}
          value={monthlySummary ? formatDzd(monthlySummary.totalDeducted) : "—"}
          icon={<CheckCircle2 className="h-6 w-6" />}
          accent="success"
          hint={monthLabel}
        />
        <StatCard
          label={t("reports.totalPending")}
          value={monthlySummary ? String(monthlySummary.totalPending) : "—"}
          icon={<Clock className="h-6 w-6" />}
          accent="warning"
          hint={t("reports.month")}
        />
        <StatCard
          label={t("reports.totalRejected")}
          value={monthlySummary ? String(monthlySummary.totalRejected) : "—"}
          icon={<XCircle className="h-6 w-6" />}
          accent="danger"
          hint={monthLabel}
        />
        <StatCard
          label={t("reports.totalAmount")}
          value={monthlySummary ? formatDzd(monthlySummary.totalAmount) : "—"}
          icon={<CalendarClock className="h-6 w-6" />}
          accent="primary"
          hint={monthLabel}
        />
      </div>

      {/* تقرير الأرباح (للسنة) — فقط لمن يملك reports.profitView */}
      {canProfitView && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader
              title={t("reports.profitReport")}
              description={String(currentYear)}
            />
            <CardContent>
              <div className="space-y-3">
                <SummaryRow
                  icon={<Wallet className="h-5 w-5" />}
                  label={t("reports.totalRevenue")}
                  value={profitReport ? formatDzd(profitReport.totalRevenue) : "—"}
                  color="primary"
                />
                {canCostView && (
                  <SummaryRow
                    icon={<TrendingDown className="h-5 w-5" />}
                    label={t("reports.totalCost")}
                    value={profitReport ? formatDzd(profitReport.totalCost) : "—"}
                    color="warning"
                  />
                )}
                <SummaryRow
                  icon={<TrendingUp className="h-5 w-5" />}
                  label={t("reports.totalProfit")}
                  value={profitReport ? formatDzd(profitReport.totalProfit) : "—"}
                  color="success"
                  emphasized
                />
              </div>
            </CardContent>
          </Card>

          {/* ملخص الشهر الحالي */}
          <Card className="lg:col-span-2">
            <CardHeader
              title={t("reports.monthlySummary")}
              description={`${monthLabel} ${currentYear}`}
              action={
                <Link to="/reports">
                  <Button variant="ghost" size="sm" leftIcon={<BarChart3 className="h-4 w-4" />}>
                    {t("reports.title")}
                  </Button>
                </Link>
              }
            />
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MiniStat
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  label={t("reports.totalDeducted")}
                  value={monthlySummary ? formatDzd(monthlySummary.totalDeducted) : "—"}
                  color="success"
                />
                <MiniStat
                  icon={<Clock className="h-4 w-4" />}
                  label={t("reports.totalPending")}
                  value={monthlySummary ? String(monthlySummary.totalPending) : "—"}
                  color="warning"
                />
                <MiniStat
                  icon={<XCircle className="h-4 w-4" />}
                  label={t("reports.totalRejected")}
                  value={monthlySummary ? String(monthlySummary.totalRejected) : "—"}
                  color="danger"
                />
                <MiniStat
                  icon={<CalendarClock className="h-4 w-4" />}
                  label={t("reports.totalAmount")}
                  value={monthlySummary ? formatDzd(monthlySummary.totalAmount) : "—"}
                  color="primary"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* اختصارات سريعة */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickLink
          to="/customers"
          icon={<Users className="h-6 w-6" />}
          label={t("layout.customers")}
          accent="primary"
        />
        <QuickLink
          to="/contracts"
          icon={<FileText className="h-6 w-6" />}
          label={t("layout.contracts")}
          accent="accent"
        />
        <QuickLink
          to="/debits"
          icon={<CalendarClock className="h-6 w-6" />}
          label={t("layout.debits")}
          accent="warning"
        />
        <QuickLink
          to="/payments"
          icon={<Receipt className="h-6 w-6" />}
          label={t("layout.payments")}
          accent="success"
        />
      </div>
    </div>
  );
}

// ============================================================
// Helpers
// ============================================================
type Accent = "primary" | "accent" | "success" | "warning" | "danger";

function SummaryRow({
  icon,
  label,
  value,
  color,
  emphasized,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: "primary" | "warning" | "success";
  emphasized?: boolean;
}) {
  const colorClass: Record<string, string> = {
    primary: "text-[var(--color-primary-700)] bg-[var(--color-primary-100)]",
    warning: "text-[var(--color-warning-700)] bg-[var(--color-warning-100)]",
    success: "text-[var(--color-success-700)] bg-[var(--color-success-100)]",
  };
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className={"rounded-lg p-2 " + colorClass[color]}>
          {icon}
        </div>
        <span className={"text-sm " + (emphasized ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}>
          {label}
        </span>
      </div>
      <span
        className={
          "font-mono " +
          (emphasized
            ? "text-lg font-bold text-[var(--text-primary)]"
            : "text-sm font-medium text-[var(--text-primary)]")
        }
      >
        {value}
      </span>
    </div>
  );
}

function MiniStat({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: Accent;
}) {
  const colorClass: Record<Accent, string> = {
    primary: "text-[var(--color-primary-600)]",
    accent: "text-[var(--color-accent-600)]",
    success: "text-[var(--color-success-600)]",
    warning: "text-[var(--color-warning-600)]",
    danger: "text-[var(--color-danger-600)]",
  };
  return (
    <div className="rounded-xl bg-[var(--bg-hover)] p-3">
      <div className={"mb-1 " + colorClass[color]}>{icon}</div>
      <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
      <p className="truncate text-base font-bold text-[var(--text-primary)]">{value}</p>
    </div>
  );
}

function QuickLink({
  to,
  icon,
  label,
  accent,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  accent: Accent;
}) {
  const colorClass: Record<Accent, string> = {
    primary: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
    accent: "text-[var(--color-accent-600)] bg-[var(--color-accent-100)]",
    success: "text-[var(--color-success-600)] bg-[var(--color-success-100)]",
    warning: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
    danger: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
  };
  return (
    <Link to={to}>
      <Card hoverable>
        <CardContent>
          <div className="flex items-center gap-3">
            <div className={"flex h-12 w-12 shrink-0 items-center justify-center rounded-xl " + colorClass[accent]}>
              {icon}
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
              <p className="text-xs text-[var(--text-muted)]">{label}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function getMonthLabel(month: number, t: ReturnType<typeof useTranslation>["t"]): string {
  const isFr = t("reports.month") === "Mois";
  const ar = [
    "جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان",
    "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
  ];
  const fr = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
  ];
  const names = isFr ? fr : ar;
  return names[month - 1] ?? String(month);
}

function getGreeting(date: Date, t: ReturnType<typeof useTranslation>["t"]): string {
  const hour = date.getHours();
  const isFr = t("reports.month") === "Mois";
  // لا يوجد مفتاح i18n للتحية — استعمال عبارات بسيطة حسب اللغة والوقت
  if (isFr) {
    if (hour < 12) return "Bonjour";
    if (hour < 18) return "Bon après-midi";
    return "Bonsoir";
  }
  if (hour < 12) return "صباح الخير";
  if (hour < 18) return "مساء الخير";
  return "مساء الخير";
}
