// frontend/src/pages/ReportsPage.tsx
// YasFacilite — صفحة التقارير (F5).
// تقريران في تبويبات:
//   1. تقرير الأرباح (reports:getProfitReport) — يحتاج reports.profitView
//   2. الملخص الشهري (reports:getMonthlySummary) — متاح للجميع
//
// ملاحظة: التكلفة (costPrice) تُعرض فقط لمن يملك reports.costView.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  Receipt,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Label,
  Select,
  DataTable,
  Card,
  CardContent,
  EmptyState,
  Tabs,
  type Column,
  type SelectOption,
} from "../components/ui";
import { useIpcQuery, useCan } from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import type { ProfitReport, MonthlySummary } from "../types/ipc";

// ============================================================
// Page
// ============================================================
export function ReportsPage() {
  const { t } = useTranslation();

  // الصلاحيات
  const canProfitView = useCan("reports.profitView");

  // السنة الحالية افتراضيًا
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const yearOptions: SelectOption[] = Array.from({ length: 6 }, (_, i) => {
    const y = currentYear - 3 + i;
    return { value: y, label: String(y) };
  });

  // تبويب افتراضي: تقرير الأرباح إن سُمح، وإلا الملخص الشهري
  const [activeTab, setActiveTab] = useState(canProfitView ? "profit" : "monthly");

  const tabs = [
    {
      id: "profit",
      label: t("reports.profitReport"),
      icon: <TrendingUp className="h-4 w-4" />,
      disabled: !canProfitView,
      children: null as React.ReactNode,
    },
    {
      id: "monthly",
      label: t("reports.monthlySummary"),
      icon: <CalendarClock className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("reports.title")}
        description={t("reports.profitReport")}
        icon={<BarChart3 className="h-5 w-5" />}
      />

      <Tabs
        items={tabs}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === "profit" && canProfitView && (
        <ProfitReportSection yearOptions={yearOptions} defaultYear={currentYear} />
      )}

      {activeTab === "monthly" && (
        <MonthlySummarySection
          yearOptions={yearOptions}
          defaultYear={currentYear}
          defaultMonth={currentMonth}
        />
      )}
    </div>
  );
}

// ============================================================
// قسم تقرير الأرباح
// ============================================================
function ProfitReportSection({
  yearOptions,
  defaultYear,
}: {
  yearOptions: SelectOption[];
  defaultYear: number;
}) {
  const { t } = useTranslation();
  const canCostView = useCan("reports.costView");
  const [year, setYear] = useState<number>(defaultYear);

  const { data, isLoading } = useIpcQuery(
    "reports:getProfitReport",
    { year },
    { cacheKey: `reports:getProfitReport:${year}` }
  );

  const report: ProfitReport | undefined = data;

  return (
    <div className="space-y-4">
      {/* فلتر السنة */}
      <Card>
        <CardContent>
          <div className="max-w-xs">
            <Label>{t("reports.year")}</Label>
            <Select
              options={yearOptions}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            />
          </div>
        </CardContent>
      </Card>

      {/* بطاقات الإجماليات */}
      {report && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard
            icon={<Wallet className="h-5 w-5" />}
            label={t("reports.totalRevenue")}
            value={formatDzd(report.totalRevenue)}
            color="primary"
          />
          {canCostView && (
            <SummaryCard
              icon={<TrendingDown className="h-5 w-5" />}
              label={t("reports.totalCost")}
              value={formatDzd(report.totalCost)}
              color="warning"
            />
          )}
          <SummaryCard
            icon={<TrendingUp className="h-5 w-5" />}
            label={t("reports.totalProfit")}
            value={formatDzd(report.totalProfit)}
            color="success"
          />
        </div>
      )}

      {/* جدول تفصيلي بالمنتجات */}
      <ProfitItemsTable
        items={report?.items ?? []}
        isLoading={isLoading}
        canCostView={canCostView}
      />
    </div>
  );
}

function ProfitItemsTable({
  items,
  isLoading,
  canCostView,
}: {
  items: ProfitReport["items"];
  isLoading: boolean;
  canCostView: boolean;
}) {
  const { t } = useTranslation();

  const columns: Column<ProfitReport["items"][number]>[] = [
    {
      key: "productName",
      header: t("reports.product"),
      sortValue: (i) => i.productName,
      render: (i) => (
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="font-medium text-[var(--text-primary)]">{i.productName}</span>
        </div>
      ),
    },
    {
      key: "sellingPrice",
      header: t("reports.sellingPrice"),
      sortValue: (i) => i.sellingPrice,
      align: "end",
      render: (i) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(i.sellingPrice)}
        </span>
      ),
    },
  ];

  if (canCostView) {
    columns.push({
      key: "costPrice",
      header: t("reports.costPrice"),
      sortValue: (i) => i.costPrice ?? 0,
      align: "end",
      render: (i) => (
        <span className="text-sm text-[var(--text-secondary)]">
          {i.costPrice != null ? formatDzd(i.costPrice) : "—"}
        </span>
      ),
    });
    columns.push({
      key: "profit",
      header: t("reports.profit"),
      sortValue: (i) => i.profit,
      align: "end",
      render: (i) => (
        <span
          className={
            "font-semibold " +
            (i.profit >= 0
              ? "text-[var(--color-success-600)]"
              : "text-[var(--color-danger-600)]")
          }
        >
          {formatDzd(i.profit)}
        </span>
      ),
    });
  }

  columns.push({
    key: "date",
    header: t("reports.date"),
    sortValue: (i) => i.date,
    render: (i) => (
      <span className="font-mono text-xs text-[var(--text-muted)]">
        {formatDate(i.date)}
      </span>
    ),
  });

  return (
    <DataTable<ProfitReport["items"][number]>
      columns={columns}
      rows={items}
      rowKey={(i) => `${i.productName}-${i.date}`}
      isLoading={isLoading}
      loadingRows={6}
      emptyTitle={t("reports.noData")}
      emptyDescription={t("reports.year")}
      emptyIcon={<BarChart3 className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Receipt className="h-4 w-4" />
          <span>
            {items.length} {t("reports.product")}
          </span>
        </div>
      }
    />
  );
}

// ============================================================
// قسم الملخص الشهري
// ============================================================
function MonthlySummarySection({
  yearOptions,
  defaultYear,
  defaultMonth,
}: {
  yearOptions: SelectOption[];
  defaultYear: number;
  defaultMonth: number;
}) {
  const { t } = useTranslation();
  const [year, setYear] = useState<number>(defaultYear);
  const [month, setMonth] = useState<number>(defaultMonth);

  const monthOptions: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: monthLabel(i + 1, t),
  }));

  const { data, isLoading } = useIpcQuery(
    "reports:getMonthlySummary",
    { month, year },
    { cacheKey: `reports:getMonthlySummary:${year}:${month}` }
  );

  const summary: MonthlySummary | undefined = data;

  return (
    <div className="space-y-4">
      {/* فلتر الشهر + السنة */}
      <Card>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>{t("reports.month")}</Label>
              <Select
                options={monthOptions}
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>{t("reports.year")}</Label>
              <Select
                options={yearOptions}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* بطاقات الملخص */}
      {summary && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            icon={<CheckCircle2 className="h-5 w-5" />}
            label={t("reports.totalDeducted")}
            value={formatDzd(summary.totalDeducted)}
            color="success"
          />
          <SummaryCard
            icon={<XCircle className="h-5 w-5" />}
            label={t("reports.totalRejected")}
            value={String(summary.totalRejected)}
            color="danger"
          />
          <SummaryCard
            icon={<Clock className="h-5 w-5" />}
            label={t("reports.totalPending")}
            value={String(summary.totalPending)}
            color="warning"
          />
          <SummaryCard
            icon={<Wallet className="h-5 w-5" />}
            label={t("reports.totalAmount")}
            value={formatDzd(summary.totalAmount)}
            color="primary"
          />
        </div>
      )}

      {isLoading && (
        <Card>
          <CardContent>
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse-soft rounded-xl bg-[var(--bg-hover)]"
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && summary && summary.totalAmount === 0 && (
        <Card>
          <CardContent>
            <EmptyState
              title={t("reports.noData")}
              description={`${monthLabel(month, t)} ${year}`}
              icon={<CalendarClock className="h-8 w-8" />}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// Helpers
// ============================================================
type SummaryColor = "primary" | "success" | "warning" | "danger";

function SummaryCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: SummaryColor;
}) {
  const colorClass: Record<SummaryColor, string> = {
    primary: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
    success: "text-[var(--color-success-600)] bg-[var(--color-success-100)]",
    warning: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
    danger: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
  };
  return (
    <Card>
      <CardContent>
        <div className="flex items-center gap-3">
          <div className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-lg " + colorClass[color]}>
            {icon}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
            <p className="truncate text-xl font-bold text-[var(--text-primary)]">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function monthLabel(month: number, t: ReturnType<typeof useTranslation>["t"]): string {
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
