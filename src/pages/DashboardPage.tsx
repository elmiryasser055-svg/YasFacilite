
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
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

// ============================================================
// Helpers عامة
// ============================================================

// تنسيق مبلغ بأمان: أي قيمة مفقودة/غير رقمية تظهر "—" بدل undefined/NaN.
const fmt = (v: number | null | undefined): string =>
  v == null || typeof v !== "number" || Number.isNaN(v) ? "—" : formatDzd(v);

type Accent = "primary" | "accent" | "success" | "warning" | "danger";

function SummaryRow({
  icon,
  label,
  value,
  color,
  emphasized,
}: {
  icon: ReactNode;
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
  icon: ReactNode;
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
  description,
  accent,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  // وصف اختياري أسفل العنوان — إن لم يُمرَّر يُخفى السطر
  // (كان الكود القديم يطبع الاسم نفسه مرتين).
  description?: string;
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
              {description && (
                <p className="text-xs text-[var(--text-muted)]">{description}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function getMonthLabel(month: number, isFr: boolean): string {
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

function getGreeting(date: Date, isFr: boolean): string {
  const hour = date.getHours();
  // لا يوجد مفتاح i18n للتحية — استعمال عبارات بسيطة حسب اللغة والوقت
  if (isFr) {
    if (hour < 12) return "Bonjour";
    if (hour < 18) return "Bon après-midi";
    return "Bonsoir";
  }
  if (hour < 12) return "صباح الخير";
  return "مساء الخير";
}

// ============================================================
// الصفحة
// ============================================================

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const session = useAuthStore((s) => s.session);

  // الصلاحيات
  const canProfitView = useCan("reports.profitView");
  const canCostView = useCan("reports.costView");

  // كشف اللغة عبر resolvedLanguage (أدق من مقارنة نص الترجمة)
  const isFr = (i18n.resolvedLanguage ?? "ar").startsWith("fr");

  // الشهر والسنة الحالية
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const monthLabel = getMonthLabel(currentMonth, isFr);
  const greeting = getGreeting(now, isFr);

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

  return (
    <div className="space-y-5">
      {/* <PageHeader
        title={`${greeting}، ${session?.storeName ?? ""}`}
        description={`${t("common.today")}: ${monthLabel} ${currentYear}`}
        icon={<TrendingUp className="h-5 w-5" />}
      /> */}

      {/* بطاقات إحصائية رئيسية — ملخص الشهر الحالي */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("reports.totalDeducted")}
          // 🔧 collected وليس totalDeducted — الاسم الفعلي في العقد
          // (collected = المقتطع + المدفوع يدويًا)
          value={fmt(monthlySummary?.collected)}
          icon={<CheckCircle2 className="h-6 w-6" />}
          accent="success"
          hint={monthLabel}
        />
        <StatCard
          label={t("reports.totalPending")}
          // 🔧 الصحيح pending وليس totalPending — الاسم الفعلي في العقد
          value={fmt(monthlySummary?.pending)}
          icon={<Clock className="h-6 w-6" />}
          accent="warning"
          hint={
            monthlySummary?.pendingCount != null
              ? `${monthlySummary.pendingCount} ${t("reports.count")}`
              : monthLabel
          }
        />
        <StatCard
          label={t("reports.totalRejected")}
          value={fmt(monthlySummary?.totalRejected)}
          icon={<XCircle className="h-6 w-6" />}
          accent="danger"
          hint={monthLabel}
        />
        <StatCard
          label={t("reports.totalAmount")}
          value={fmt(monthlySummary?.totalAmount)}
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
                  value={fmt(profitReport?.totalRevenue)}
                  color="primary"
                />
                {canCostView && (
                  <SummaryRow
                    icon={<TrendingDown className="h-5 w-5" />}
                    label={t("reports.totalCost")}
                    value={fmt(profitReport?.totalCost)}
                    color="warning"
                  />
                )}
                <SummaryRow
                  icon={<TrendingUp className="h-5 w-5" />}
                  label={t("reports.totalProfit")}
                  value={fmt(profitReport?.totalProfit)}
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
                  // 🔧 collected وليس totalDeducted
                  value={fmt(monthlySummary?.collected)}
                  color="success"
                />
                <MiniStat
                  icon={<Clock className="h-4 w-4" />}
                  label={t("reports.totalPending")}
                  // 🔧 الصحيح pending وليس totalPending
                  value={fmt(monthlySummary?.pending)}
                  color="warning"
                />
                <MiniStat
                  icon={<XCircle className="h-4 w-4" />}
                  label={t("reports.totalRejected")}
                  value={fmt(monthlySummary?.totalRejected)}
                  color="danger"
                />
                <MiniStat
                  icon={<CalendarClock className="h-4 w-4" />}
                  label={t("reports.totalAmount")}
                  value={fmt(monthlySummary?.totalAmount)}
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