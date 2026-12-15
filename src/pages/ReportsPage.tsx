import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  Banknote,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Info,
  Package,
  Percent,
  Receipt,
  Search,
  ShieldAlert,
  TrendingUp,
  UserX,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";



import { PageHeader } from "../components/layout/PageHeader";
import {
  Label,
  Select,
  Input,
  DataTable,
  Card,
  CardContent,
  EmptyState,
  Tabs,
  type Column,
  type SelectOption,
} from "../components/ui";
import { useIpcQuery, useCan, useDebounce } from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import type {
  ProfitReport,
  MonthlySummary,
  YearTrend,
  MonthTrendPoint,
  OutstandingReport,
  RiskCustomersResult,
  TopProductsResult,
  TopProduct,
  TopCustomersResult,
  TopCustomer,
  StatusStat,
  CustomerReceivable,
  ReceivableSeverity,
  DelinquentCustomer,
} from "../types/ipc";

// ============================================================
// Page
// ============================================================
export function ReportsPage() {
  const { t } = useTranslation();

  // الصلاحيات
  const canProfitView = useCan("reports.profitView");

  // السنة/الشهر الحاليان افتراضيًا
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const yearOptions: SelectOption[] = Array.from({ length: 6 }, (_, i) => {
    const y = currentYear - 3 + i;
    return { value: y, label: String(y) };
  });

  // التبويب الافتراضي: الملخص الشهري — قلب النشاط (التحصيل)
  const [activeTab, setActiveTab] = useState("monthly");

  const tabs = [
    {
      id: "monthly",
      label: t("reports.monthlySummary"),
      icon: <CalendarClock className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "trend",
      label: t("reports.yearTrend"),
      icon: <Activity className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "outstanding",
      label: t("reports.outstanding"),
      icon: <AlertTriangle className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "delinquent",
      label: t("reports.delinquentTab"),
      icon: <UserX className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "risk",
      label: t("reports.riskCustomers"),
      icon: <ShieldAlert className="h-4 w-4" />,
      disabled: false,
      children: null as React.ReactNode,
    },
    {
      id: "profit",
      label: t("reports.profitReport"),
      icon: <TrendingUp className="h-4 w-4" />,
      disabled: !canProfitView,
      children: null as React.ReactNode,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("reports.title")}
        description={t("reports.pageDescription")}
        icon={<BarChart3 className="h-5 w-5" />}
      />

      <Tabs
        items={tabs}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === "monthly" && (
        <MonthlySummarySection
          yearOptions={yearOptions}
          defaultYear={currentYear}
          defaultMonth={currentMonth}
        />
      )}

      {activeTab === "trend" && (
        <YearTrendSection yearOptions={yearOptions} defaultYear={currentYear} />
      )}

      {activeTab === "outstanding" && (
        <div className="space-y-6">
          <OutstandingSection />
          <ReceivablesByCustomerSection />
        </div>
      )}

      {activeTab === "delinquent" && <DelinquentCustomersSection />}

      {activeTab === "risk" && <RiskCustomersSection />}

      {activeTab === "profit" && canProfitView && (
        <ProfitReportSection yearOptions={yearOptions} defaultYear={currentYear} />
      )}
    </div>
  );
}

// ============================================================
// قسم الملخص الشهري — التحصيل + تفصيل الحالات + فئات الاقتطاع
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

      {isLoading && <SectionSkeleton rows={3} />}

      {!isLoading && summary && (
        <>
          {/* بطاقات الإجماليات */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              icon={<Wallet className="h-5 w-5" />}
              label={t("reports.totalDue")}
              value={formatDzd(summary.totalDue)}
              hint={`${summary.totalCount} ${t("reports.installmentsCount")}`}
              description={t("reports.explain.monthlyTotalDue")}
              color="primary"
            />
            <SummaryCard
              icon={<CheckCircle2 className="h-5 w-5" />}
              label={t("reports.collected")}
              value={formatDzd(summary.collected)}
              hint={`${summary.collectionRate.toFixed(1)}%`}
              description={t("reports.explain.monthlyCollected")}
              color="success"
            />
            <SummaryCard
              icon={<Clock className="h-5 w-5" />}
              label={t("reports.status.pending")}
              value={formatDzd(summary.pending)}
              hint={`${summary.pendingCount} ${t("reports.count")}`}
              description={t("reports.explain.monthlyPending")}
              color="warning"
            />
            <SummaryCard
              icon={<XCircle className="h-5 w-5" />}
              label={t("reports.status.rejected")}
              value={formatDzd(summary.totalRejected)}
              hint={`${summary.rejectedCount} ${t("reports.count")}`}
              description={t("reports.explain.monthlyRejected")}
              color="danger"
            />
          </div>

          {/* نسبة التحصيل (مع فئات الاقتطاع) + تفصيل الحالات */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                      <Percent className="h-4 w-4" />
                      {t("reports.collectionRate")}
                    </div>
                    <span
                      className={"text-2xl font-bold " + rateColor(summary.collectionRate)}
                    >
                      {summary.collectionRate.toFixed(1)}%
                    </span>
                  </div>
                  <RateBar rate={summary.collectionRate} />
                  <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {t("reports.explain.monthlyRate")}
                  </p>

                  {summary.jourPrelBreakdown.length > 0 && (
                    <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                      {t("reports.explain.monthlyJourPrel")}
                    </p>
                  )}
                  {summary.jourPrelBreakdown.map((b) => (
                    <div key={b.jourPrel} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-muted)]">
                          {t("reports.jourPrel")} J{b.jourPrel}
                        </span>
                        <span
                          className={"font-semibold " + rateColor(b.collectionRate)}
                        >
                          {b.collectionRate.toFixed(1)}%
                        </span>
                      </div>
                      <RateBar rate={b.collectionRate} />
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          {t("reports.collected")}: {formatDzd(b.collected)}
                        </span>
                        <span>
                          {t("reports.totalDue")}: {formatDzd(b.totalDue)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
                  <Activity className="h-4 w-4" />
                  {t("reports.statusBreakdown")}
                </div>
                <p className="mb-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {t("reports.explain.monthlyStatuses")}
                </p>
                <StatusBreakdownList
                  statuses={summary.statuses}
                  totalDue={summary.totalDue}
                  t={t}
                />
              </CardContent>
            </Card>
          </div>
        </>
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
// قسم اتجاه السنة — رسم أعمدة 12 شهرًا + جدول تفصيلي
// ============================================================
function YearTrendSection({
  yearOptions,
  defaultYear,
}: {
  yearOptions: SelectOption[];
  defaultYear: number;
}) {
  const { t } = useTranslation();
  const [year, setYear] = useState<number>(defaultYear);

  const { data, isLoading } = useIpcQuery(
    "reports:getYearTrend",
    { year },
    { cacheKey: `reports:getYearTrend:${year}` }
  );

  const trend: YearTrend | undefined = data;
  const months: MonthTrendPoint[] = trend?.months ?? [];

  const yearDue = months.reduce((s, m) => s + m.totalDue, 0);
  const yearCollected = months.reduce((s, m) => s + m.collected, 0);
  const yearRate = yearDue > 0 ? (yearCollected / yearDue) * 100 : 0;

  const columns: Column<MonthTrendPoint>[] = [
    {
      key: "month",
      header: t("reports.month"),
      sortValue: (m) => m.month,
      render: (m) => (
        <span className="font-medium text-[var(--text-primary)]">
          {monthLabel(m.month, t)}
        </span>
      ),
    },
    {
      key: "totalDue",
      header: t("reports.totalDue"),
      sortValue: (m) => m.totalDue,
      align: "end",
      render: (m) => (
        <span className="text-[var(--text-primary)]">{formatDzd(m.totalDue)}</span>
      ),
    },
    {
      key: "collected",
      header: t("reports.collected"),
      sortValue: (m) => m.collected,
      align: "end",
      render: (m) => (
        <span className="font-semibold text-[var(--color-success-600)]">
          {formatDzd(m.collected)}
        </span>
      ),
    },
    {
      key: "pending",
      header: t("reports.status.pending"),
      sortValue: (m) => m.pending,
      align: "end",
      render: (m) => (
        <span className="text-[var(--color-warning-600)]">
          {formatDzd(m.pending)}
        </span>
      ),
    },
    {
      key: "collectionRate",
      header: t("reports.collectionRate"),
      sortValue: (m) => m.collectionRate,
      align: "end",
      render: (m) => (
        <span className={"font-semibold " + rateColor(m.collectionRate)}>
          {m.collectionRate.toFixed(1)}%
        </span>
      ),
    },
  ];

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

      {isLoading && <SectionSkeleton rows={3} />}

      {!isLoading && (
        <>
          {/* الرسم البياني */}
          <Card>
            <CardContent>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
                  <Activity className="h-4 w-4" />
                  {t("reports.yearTrend")}
                </div>
                <ChartLegend
                  items={[
                    { color: "bg-[var(--color-primary-600)] opacity-50", label: t("reports.legendDue") },
                    { color: "bg-[var(--color-success-600)]", label: t("reports.legendCollected") },
                  ]}
                />
              </div>
              <MonthBars months={months} t={t} />
            </CardContent>
          </Card>

          {/* الجدول التفصيلي */}
          <DataTable<MonthTrendPoint>
            columns={columns}
            rows={months}
            rowKey={(m) => m.month}
            isLoading={isLoading}
            loadingRows={6}
            emptyTitle={t("reports.noData")}
            emptyDescription={String(year)}
            emptyIcon={<Activity className="h-8 w-8" />}
            toolbar={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
                <span className="font-medium">{t("reports.yearTotals")}:</span>
                <span>
                  {t("reports.totalDue")}{" "}
                  <b className="text-[var(--text-primary)]">{formatDzd(yearDue)}</b>
                </span>
                <span>
                  {t("reports.collected")}{" "}
                  <b className="text-[var(--color-success-600)]">
                    {formatDzd(yearCollected)}
                  </b>
                </span>
                <span>
                  {t("reports.collectionRate")}{" "}
                  <b className={rateColor(yearRate)}>{yearRate.toFixed(1)}%</b>
                </span>
              </div>
            }
          />
          <TableHint text={t("reports.explain.trendTotals")} />
        </>
      )}
    </div>
  );
}

// ============================================================
// قسم المتأخرات — متأخر / مستحق هذا الشهر / قادم + أعمار الدين
// ============================================================
function OutstandingSection() {
  const { t } = useTranslation();

  const { data, isLoading } = useIpcQuery(
    "reports:getOutstanding",
    {},
    { cacheKey: "reports:getOutstanding" }
  );

  const report: OutstandingReport | undefined = data;
  const maxBucket = Math.max(...(report?.aging.map((b) => b.amount) ?? [0]), 0);

  return (
    <div className="space-y-4">
      {isLoading && <SectionSkeleton rows={3} />}

      {!isLoading && report && (
        <>
          {/* بطاقات الحالات */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryCard
              icon={<AlertTriangle className="h-5 w-5" />}
              label={t("reports.overdue")}
              value={formatDzd(report.overdueAmount)}
              hint={`${report.overdueCount} ${t("reports.count")}`}
              description={t("reports.explain.outstandingOverdue")}
              color="danger"
            />
            <SummaryCard
              icon={<CalendarClock className="h-5 w-5" />}
              label={t("reports.dueThisMonth")}
              value={formatDzd(report.dueThisMonthAmount)}
              hint={`${report.dueThisMonthCount} ${t("reports.count")}`}
              description={t("reports.explain.outstandingDueThisMonth")}
              color="warning"
            />
            <SummaryCard
              icon={<CalendarDays className="h-5 w-5" />}
              label={t("reports.upcoming")}
              value={formatDzd(report.upcomingAmount)}
              hint={`${report.upcomingCount} ${t("reports.count")}`}
              description={t("reports.explain.outstandingUpcoming")}
              color="primary"
            />
          </div>

          {/* أعمار المتأخرات */}
          <Card>
            <CardContent>
              {report.overdueCount === 0 ? (
                <EmptyState
                  title={t("reports.noOutstanding")}
                  description={t("reports.agingTitle")}
                  icon={<CheckCircle2 className="h-8 w-8" />}
                />
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
                    <AlertTriangle className="h-4 w-4" />
                    {t("reports.agingTitle")}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {t("reports.explain.outstandingAging")}
                  </p>
                  {report.aging.map((b) => (
                    <div key={b.bucket} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-secondary)]">
                            {t(`reports.aging.b${bucketIndex(b.bucket)}`)}
                          </span>
                          <span className="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                            {b.count} {t("reports.count")}
                          </span>
                        </div>
                        <span className="font-semibold text-[var(--color-danger-600)]">
                          {formatDzd(b.amount)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
                        <div
                          className="h-full rounded-full bg-[var(--color-danger-600)]"
                          style={{
                            width: `${
                              maxBucket > 0 ? (b.amount / maxBucket) * 100 : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// ============================================================
// المتأخرات حسب الزبون — تجميع الأقساط المتأخرة (محجوبة + فائتة)
// لكل زبون: أسوأ حالة، عدد الأقساط، المبلغ، أقدم استحقاق
// ============================================================
function ReceivablesByCustomerSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const { data, isLoading } = useIpcQuery(
    "reports:getReceivablesByCustomer",
    { page, pageSize },
    { cacheKey: `reports:getReceivablesByCustomer:${page}` }
  );

  const result = data;
  const items: CustomerReceivable[] = result?.items ?? [];
  const totalCustomers: number = result?.total ?? 0;
  const totalPages: number = result?.totalPages ?? 1;

  const pageOptions: SelectOption[] = Array.from({ length: totalPages }, (_, i) => ({
    value: i + 1,
    label: `${i + 1} / ${totalPages}`,
  }));

  // شارة أسوأ حالة — دالة موحّدة مع قسم المتوقفين عن الدفع
  const sevMeta = severityMeta(t);

  const columns: Column<CustomerReceivable>[] = [
    {
      key: "customerName",
      header: t("reports.customer"),
      sortValue: (c) => c.customerName,
      render: (c) => (
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="font-medium text-[var(--text-primary)]">{c.customerName}</span>
        </div>
      ),
    },
    {
      key: "ccp",
      header: "CCP",
      sortValue: (c) => c.ccp,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {c.ccp}/{c.ccpKey}
        </span>
      ),
    },
    {
      key: "worstSeverity",
      header: t("reports.statusBreakdown"),
      sortValue: (c) => c.worstSeverity,
      render: (c) => (
        <span
          className={
            "rounded-full px-2 py-0.5 text-xs " +
            sevMeta[c.worstSeverity].className
          }
        >
          {sevMeta[c.worstSeverity].label}
        </span>
      ),
    },
    {
      key: "totalCount",
      header: t("reports.installmentsCount"),
      sortValue: (c) => c.totalCount,
      align: "end",
      render: (c) => (
        <span className="text-sm text-[var(--text-secondary)]">{c.totalCount}</span>
      ),
    },
    {
      key: "totalAmount",
      header: t("reports.totalDue"),
      sortValue: (c) => c.totalAmount,
      align: "end",
      render: (c) => (
        <span className="font-semibold text-[var(--color-danger-600)]">
          {formatDzd(c.totalAmount)}
        </span>
      ),
    },
    {
      key: "oldestDueDate",
      header: t("reports.lastIssue"),
      sortValue: (c) => c.oldestDueDate ?? "",
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {c.oldestDueDate ? formatDate(c.oldestDueDate) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* فلتر الصفحة — نفس نمط بطاقات الفلاتر أعلاه */}
      <Card>
        <CardContent>
          <div className="max-w-xs">
            <Label>{t("reports.receivables.page")}</Label>
            <Select
              options={pageOptions}
              value={page}
              onChange={(e) => setPage(Number(e.target.value))}
            />
          </div>
        </CardContent>
      </Card>

      <DataTable<CustomerReceivable>
        columns={columns}
        rows={items}
        rowKey={(c) => c.customerId}
        isLoading={isLoading}
        loadingRows={6}
        emptyTitle={t("reports.noOutstanding")}
        emptyDescription={t("reports.noData")}
        emptyIcon={<AlertTriangle className="h-8 w-8" />}
        toolbar={
          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <Users className="h-4 w-4" />
            <span>
              {totalCustomers} {t("reports.customer")}
            </span>
          </div>
        }
      />
      <TableHint text={t("reports.explain.receivablesTable")} />
    </div>
  );
}

// ============================================================
// قسم زبائن الخطر — تكرار رفض/معارضة/حساب مغلق خلال الفترة
// ============================================================
function RiskCustomersSection() {
  const { t } = useTranslation();
  const [months, setMonths] = useState<number>(3);

  const monthsOptions: SelectOption[] = [3, 6, 12].map((m) => ({
    value: m,
    label: t("reports.lastNMonths", { count: m }),
  }));

  const { data, isLoading } = useIpcQuery(
    "reports:getRiskCustomers",
    { months },
    { cacheKey: `reports:getRiskCustomers:${months}` }
  );

  const result: RiskCustomersResult | undefined = data;
  const items: RiskCustomersResult["items"] = result?.items ?? [];

  const columns: Column<RiskCustomersResult["items"][number]>[] = [
    {
      key: "name",
      header: t("reports.customer"),
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--color-warning-600)]" />
          <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
        </div>
      ),
    },
    {
      key: "ccp",
      header: "CCP",
      sortValue: (c) => c.ccp,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">{c.ccp}</span>
      ),
    },
    {
      key: "rejectedCount",
      header: t("reports.status.rejected"),
      sortValue: (c) => c.rejectedCount,
      align: "end",
      render: (c) => (
        <span className="text-[var(--color-danger-600)]">{c.rejectedCount}</span>
      ),
    },
    {
      key: "oppositionCount",
      header: t("reports.status.opposition"),
      sortValue: (c) => c.oppositionCount,
      align: "end",
      render: (c) => (
        <span className="text-[var(--color-warning-600)]">{c.oppositionCount}</span>
      ),
    },
    {
      key: "accountClosedCount",
      header: t("reports.status.account_closed"),
      sortValue: (c) => c.accountClosedCount,
      align: "end",
      render: (c) => (
        <span className="text-[var(--color-danger-600)]">{c.accountClosedCount}</span>
      ),
    },
    {
      key: "totalAmount",
      header: t("reports.totalDue"),
      sortValue: (c) => c.totalAmount,
      align: "end",
      render: (c) => (
        <span className="font-semibold text-[var(--color-danger-600)]">
          {formatDzd(c.totalAmount)}
        </span>
      ),
    },
    {
      key: "lastIssueDate",
      header: t("reports.lastIssue"),
      sortValue: (c) => c.lastIssueDate ?? "",
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {c.lastIssueDate ? formatDate(c.lastIssueDate) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <div className="max-w-xs">
            <Label>{t("reports.monthsBack")}</Label>
            <Select
              options={monthsOptions}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
            />
          </div>
        </CardContent>
      </Card>

      <DataTable<RiskCustomersResult["items"][number]>
        columns={columns}
        rows={items}
        rowKey={(c) => c.customerId}
        isLoading={isLoading}
        loadingRows={6}
        emptyTitle={t("reports.noRiskCustomers")}
        emptyDescription={t("reports.riskHint")}
        emptyIcon={<Users className="h-8 w-8" />}
        toolbar={
          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <Users className="h-4 w-4" />
            <span>
              {items.length} {t("reports.customer")}
            </span>
          </div>
        }
      />
      <TableHint text={t("reports.explain.riskTable")} />
    </div>
  );
}

// ============================================================
// قسم الزبائن المتوقفين عن الدفع — عقودهم ودفعاتهم ومتبقيهم
// تعريف المتوقف: لديه أقساط فات استحقاقها ولم تُحصّل بعد (معلّقة أو
// محجوبة). الإجماليات (إجمالي الدين وغيره) تُحسب في الباكند فوق كل
// الزبائن المطابقين — لا صفحة العرض فقط.
// البحث بالاسم أو CCP + فلترة بالحالة والفترة، مع ترقيم من الباكند.
// ============================================================
function DelinquentCustomersSection() {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState<string>("");
  const { debounced: debouncedSearch } = useDebounce(searchInput.trim(), 300);
  const [severity, setSeverity] = useState<"all" | ReceivableSeverity>("all");
  const [months, setMonths] = useState<number>(0); // 0 = كل الفترات
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // إعادة الترقيم عند تغيير الفلترة أو البحث
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, severity, months]);

  const searchParam = debouncedSearch || undefined;
  const { data, isLoading } = useIpcQuery(
    "reports:getDelinquentCustomers",
    { search: searchParam, severity, months, page, pageSize },
    {
      cacheKey: `reports:getDelinquentCustomers:${severity}:${months}:${
        searchParam ?? ""
      }:${page}`,
    }
  );

  const result = data;
  const items: DelinquentCustomer[] = result?.items ?? [];
  const totals = result?.totals;

  const periodOptions: SelectOption[] = [
    { value: 0, label: t("reports.delinquent.periodAll") },
    ...[3, 6, 12].map((m) => ({
      value: m,
      label: t("reports.lastNMonths", { count: m }),
    })),
  ];

  // فلتر الحالة — الكل / فائت / مرفوض / معارضة / حساب مغلق
  const severityFilters: { value: "all" | ReceivableSeverity; labelKey: string }[] = [
    { value: "all", labelKey: "reports.delinquent.severityAll" },
    { value: "missed", labelKey: "reports.status.pending" },
    { value: "rejected", labelKey: "reports.status.rejected" },
    { value: "opposition", labelKey: "reports.status.opposition" },
    { value: "account_closed", labelKey: "reports.status.account_closed" },
  ];

  // شارة أسوأ حالة — دالة موحّدة مع قسم المتأخرات حسب الزبون
  const sevMeta = severityMeta(t);

  const columns: Column<DelinquentCustomer>[] = [
    {
      key: "customerName",
      header: t("reports.customer"),
      sortValue: (c) => c.customerName,
      render: (c) => (
        <div className="flex items-center gap-2">
          <UserX className="h-4 w-4 shrink-0 text-[var(--color-danger-600)]" />
          <span className="font-medium text-[var(--text-primary)]">{c.customerName}</span>
        </div>
      ),
    },
    {
      key: "ccp",
      header: "CCP",
      sortValue: (c) => c.ccp,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {c.ccp}
          {c.ccpKey ? `/${c.ccpKey}` : ""}
        </span>
      ),
    },
    {
      key: "contractsCount",
      header: t("reports.delinquent.contracts"),
      sortValue: (c) => c.contractsCount,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          {c.contractRefs.length > 0 ? c.contractRefs.join(" · ") : "—"}
        </span>
      ),
    },
    {
      key: "worstSeverity",
      header: t("reports.delinquent.worstStatus"),
      sortValue: (c) => c.worstSeverity,
      render: (c) => (
        <span
          className={
            "rounded-full px-2 py-0.5 text-xs " +
            sevMeta[c.worstSeverity].className
          }
        >
          {sevMeta[c.worstSeverity].label}
        </span>
      ),
    },
    {
      key: "overdueCount",
      header: t("reports.delinquent.overdue"),
      sortValue: (c) => c.overdueAmount,
      align: "end",
      render: (c) => (
        <div>
          <div className="font-semibold text-[var(--color-danger-600)]">
            {formatDzd(c.overdueAmount)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {c.overdueCount} {t("reports.delinquent.installmentsUnit")}
          </div>
        </div>
      ),
    },
    {
      key: "paidAmount",
      header: t("reports.delinquent.paid"),
      sortValue: (c) => c.paidAmount,
      align: "end",
      render: (c) => (
        <div>
          <div className="font-semibold text-[var(--color-success-600)]">
            {formatDzd(c.paidAmount)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {c.paidCount} {t("reports.delinquent.installmentsUnit")}
          </div>
        </div>
      ),
    },
    {
      key: "remainingAmount",
      header: t("reports.delinquent.remaining"),
      sortValue: (c) => c.remainingAmount,
      align: "end",
      render: (c) => (
        <div>
          <div className="font-bold text-[var(--text-primary)]">
            {formatDzd(c.remainingAmount)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {c.remainingCount} {t("reports.delinquent.installmentsUnit")}
          </div>
        </div>
      ),
    },
    {
      key: "oldestDueDate",
      header: t("reports.delinquent.oldestDue"),
      sortValue: (c) => c.oldestDueDate ?? "",
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {c.oldestDueDate ? formatDate(c.oldestDueDate) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* الفلترة: بحث بالاسم أو CCP + الحالة + الفترة */}
      <Card>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="delinquent-search">{t("reports.delinquent.search")}</Label>
              <div className="relative w-full">
                <span className="pointer-events-none absolute inset-y-0 inline-start-0 flex items-center ps-3 text-[var(--text-muted)]">
                  <Search className="h-4 w-4" />
                </span>
                <Input
                  id="delinquent-search"
                  type="text"
                  className="ps-10 pe-10"
                  placeholder={t("reports.delinquent.searchPlaceholder")}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="absolute inset-y-0 inline-end-0 flex items-center pe-3 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label={t("common.cancel")}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div>
              <Label>{t("reports.delinquent.period")}</Label>
              <Select
                options={periodOptions}
                value={months}
                onChange={(e) => setMonths(Number(e.target.value))}
              />
            </div>
          </div>

          {/* فلتر الحالة — أزرار: الكل / فائت / مرفوض / معارضة / حساب مغلق */}
          <div className="mt-4">
            <Label>{t("reports.delinquent.filterStatus")}</Label>
            <div className="mt-1 flex flex-wrap gap-2">
              {severityFilters.map((btn) => {
                const active = severity === btn.value;
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() => setSeverity(btn.value)}
                    className={
                      "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors " +
                      (active
                        ? "border-[var(--color-primary-600)] bg-[var(--color-primary-600)] text-white shadow-sm"
                        : "border-[var(--border-light)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]")
                    }
                  >
                    {t(btn.labelKey as never)}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading && <SectionSkeleton rows={3} />}

      {!isLoading && totals && (
        <>
          {/* بطاقات الإجماليات — فوق كل الزبائن المطابقين لا صفحة العرض فقط */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              icon={<Users className="h-5 w-5" />}
              label={t("reports.delinquent.customersCard")}
              value={String(totals.customers)}
              description={t("reports.explain.delinquentCustomers")}
              color="danger"
            />
            <SummaryCard
              icon={<Wallet className="h-5 w-5" />}
              label={t("reports.delinquent.debtCard")}
              value={formatDzd(totals.remainingAmount)}
              hint={`${t("reports.delinquent.overdueHint")}: ${formatDzd(totals.overdueAmount)}`}
              description={t("reports.explain.delinquentDebt")}
              color="warning"
            />
            <SummaryCard
              icon={<AlertTriangle className="h-5 w-5" />}
              label={t("reports.delinquent.overdueCard")}
              value={formatDzd(totals.overdueAmount)}
              hint={`${totals.overdueCount} ${t("reports.delinquent.installmentsUnit")}`}
              description={t("reports.explain.delinquentOverdue")}
              color="danger"
            />
            <SummaryCard
              icon={<Banknote className="h-5 w-5" />}
              label={t("reports.delinquent.paidCard")}
              value={formatDzd(totals.paidAmount)}
              hint={`${totals.paidCount} ${t("reports.delinquent.installmentsUnit")}`}
              description={t("reports.explain.delinquentPaid")}
              color="success"
            />
          </div>

          <DataTable<DelinquentCustomer>
            columns={columns}
            rows={items}
            rowKey={(c) => c.customerId}
            isLoading={isLoading}
            loadingRows={6}
            emptyTitle={t("reports.delinquent.noDelinquent")}
            emptyDescription={t("reports.delinquent.delinquentHint")}
            emptyIcon={<CheckCircle2 className="h-8 w-8" />}
            pagination={{
              page,
              pageSize,
              total: result?.total ?? 0,
              totalPages: result?.totalPages ?? 1,
              onPageChange: setPage,
            }}
            toolbar={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
                <span className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <span>
                    {totals.customers} {t("reports.customer")}
                  </span>
                </span>
                <span>
                  {t("reports.delinquent.debtCard")}{" "}
                  <b className="text-[var(--color-danger-600)]">
                    {formatDzd(totals.remainingAmount)}
                  </b>
                </span>
              </div>
            }
          />
          <TableHint text={t("reports.explain.delinquentTable")} />
        </>
      )}
    </div>
  );
}

// ============================================================
// قسم تقرير الأرباح (موسّع: + الأكثر مبيعًا + الزبائن الأكثر شراءً)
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
            description={t("reports.explain.profitRevenue")}
            color="primary"
          />
          {canCostView && (
            <SummaryCard
              icon={<TrendingUp className="h-5 w-5 rotate-180" />}
              label={t("reports.totalCost")}
              value={formatDzd(report.totalCost)}
              description={t("reports.explain.profitCost")}
              color="warning"
            />
          )}
          <SummaryCard
            icon={<TrendingUp className="h-5 w-5" />}
            label={t("reports.totalProfit")}
            value={formatDzd(report.totalProfit)}
            description={t("reports.explain.profitProfit")}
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

      {/* الأكثر مبيعًا + الزبائن الأكثر شراءً */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <TopProductsCard year={year} />
        <TopCustomersCard year={year} />
      </div>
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
    <div className="space-y-2">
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
      <TableHint text={t("reports.explain.profitItems")} />
    </div>
  );
}

function TopProductsCard({ year }: { year: number }) {
  const { t } = useTranslation();
  const canCostView = useCan("reports.costView");

  const { data, isLoading } = useIpcQuery(
    "reports:getTopProducts",
    { year, limit: 10 },
    { cacheKey: `reports:getTopProducts:${year}` }
  );

  const result: TopProductsResult | undefined = data;
  const items: TopProduct[] = result?.items ?? [];

  const columns: Column<TopProduct>[] = [
    {
      key: "rank",
      header: t("reports.rank"),
      sortValue: (p) => p.rank,
      render: (p) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">{p.rank}</span>
      ),
    },
    {
      key: "productName",
      header: t("reports.product"),
      sortValue: (p) => p.productName,
      render: (p) => (
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="font-medium text-[var(--text-primary)]">{p.productName}</span>
        </div>
      ),
    },
    {
      key: "itemsCount",
      header: t("reports.itemsCount"),
      sortValue: (p) => p.itemsCount,
      align: "end",
      render: (p) => (
        <span className="text-sm text-[var(--text-secondary)]">{p.itemsCount}</span>
      ),
    },
    {
      key: "totalSelling",
      header: t("reports.sellingPrice"),
      sortValue: (p) => p.totalSelling,
      align: "end",
      render: (p) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(p.totalSelling)}
        </span>
      ),
    },
  ];

  if (canCostView) {
    columns.push({
      key: "totalCost",
      header: t("reports.costPrice"),
      sortValue: (p) => p.totalCost ?? 0,
      align: "end",
      render: (p) => (
        <span className="text-sm text-[var(--text-secondary)]">
          {p.totalCost != null ? formatDzd(p.totalCost) : "—"}
        </span>
      ),
    });
    columns.push({
      key: "totalProfit",
      header: t("reports.profit"),
      sortValue: (p) => p.totalProfit ?? 0,
      align: "end",
      render: (p) => (
        <span
          className={
            "font-semibold " +
            ((p.totalProfit ?? 0) >= 0
              ? "text-[var(--color-success-600)]"
              : "text-[var(--color-danger-600)]")
          }
        >
          {p.totalProfit != null ? formatDzd(p.totalProfit) : "—"}
        </span>
      ),
    });
  }

  return (
    <div className="space-y-2">
      <DataTable<TopProduct>
      columns={columns}
      rows={items}
      rowKey={(p) => `${p.rank}-${p.productName}`}
      isLoading={isLoading}
      loadingRows={5}
      emptyTitle={t("reports.noData")}
      emptyDescription={String(year)}
      emptyIcon={<Package className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Package className="h-4 w-4" />
          <span>{t("reports.topProducts")}</span>
        </div>
      }
      />
      <TableHint text={t("reports.explain.topProducts")} />
    </div>
  );
}

function TopCustomersCard({ year }: { year: number }) {
  const { t } = useTranslation();

  const { data, isLoading } = useIpcQuery(
    "reports:getTopCustomers",
    { year, limit: 10 },
    { cacheKey: `reports:getTopCustomers:${year}` }
  );

  const result: TopCustomersResult | undefined = data;
  const items: TopCustomer[] = result?.items ?? [];

  const columns: Column<TopCustomer>[] = [
    {
      key: "rank",
      header: t("reports.rank"),
      sortValue: (c) => c.rank,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">{c.rank}</span>
      ),
    },
    {
      key: "name",
      header: t("reports.customer"),
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
        </div>
      ),
    },
    {
      key: "ccp",
      header: "CCP",
      sortValue: (c) => c.ccp,
      render: (c) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">{c.ccp}</span>
      ),
    },
    {
      key: "itemsCount",
      header: t("reports.itemsCount"),
      sortValue: (c) => c.itemsCount,
      align: "end",
      render: (c) => (
        <span className="text-sm text-[var(--text-secondary)]">{c.itemsCount}</span>
      ),
    },
    {
      key: "totalSelling",
      header: t("reports.totalRevenue"),
      sortValue: (c) => c.totalSelling,
      align: "end",
      render: (c) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(c.totalSelling)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-2">
      <DataTable<TopCustomer>
      columns={columns}
      rows={items}
      rowKey={(c) => `${c.rank}-${c.customerId}`}
      isLoading={isLoading}
      loadingRows={5}
      emptyTitle={t("reports.noData")}
      emptyDescription={String(year)}
      emptyIcon={<Users className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Users className="h-4 w-4" />
          <span>{t("reports.topCustomers")}</span>
        </div>
      }
      />
      <TableHint text={t("reports.explain.topCustomers")} />
    </div>
  );
}

// ============================================================
// مكونات مساعدة — Cards / Bars / Legend / Skeleton / Hints
// ============================================================
type SummaryColor = "primary" | "success" | "warning" | "danger";

function SummaryCard({
  icon,
  label,
  value,
  hint,
  description,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  // hint: قيمة ديناميكية إضافية (عدّاد، نسبة...) — سطر واحد مقتطع
  hint?: string;
  // description: شرح ثابت لمعنى القيمة — يظهر تحت القيمة ليقرأه المستخدم
  description?: string;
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
            {hint && (
              <p className="truncate text-[11px] text-[var(--text-muted)]">{hint}</p>
            )}
            {description && (
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                {description}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// شريط نسبة التحصيل
function RateBar({ rate }: { rate: number }) {
  const clamped = Math.min(100, Math.max(0, rate));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
      <div
        className="h-full rounded-full bg-[var(--color-success-600)]"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

// قائمة تفصيل الحالات — مقدار كل حالة من الإجمالي المستحق
function StatusBreakdownList({
  statuses,
  totalDue,
  t,
}: {
  statuses: StatusStat[];
  totalDue: number;
  t: ReturnType<typeof useTranslation>["t"];
}) {
  const meta = statusMeta(t);
  const active = statuses
    .filter((s) => s.count > 0)
    .sort((a, b) => b.amount - a.amount);

  if (active.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-[var(--text-muted)]">
        {t("reports.noData")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {active.map((s) => {
        const m = meta[s.status];
        if (!m) return null;
        const w = totalDue > 0 ? Math.min(100, (s.amount / totalDue) * 100) : 0;
        return (
          <div key={s.status} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                {m.icon}
                <span className="text-[var(--text-secondary)]">{m.label}</span>
                <span className="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                  {s.count} {t("reports.count")}
                </span>
              </div>
              <span className="font-semibold text-[var(--text-primary)]">
                {formatDzd(s.amount)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
              <div className={"h-full rounded-full " + m.bar} style={{ width: `${w}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// رسم أعمدة CSS — مستحق مقابل محصّل لكل شهر (LTR حتى يبقى الترتيب زمنيًا)
function MonthBars({
  months,
  t,
}: {
  months: MonthTrendPoint[];
  t: ReturnType<typeof useTranslation>["t"];
}) {
  const max = Math.max(...months.map((m) => Math.max(m.totalDue, m.collected)), 1);

  return (
    <div className="flex items-end gap-1 sm:gap-2" dir="ltr">
      {months.map((m) => {
        const dueH =
          m.totalDue > 0
            ? Math.max(3, Math.round((m.totalDue / max) * 100))
            : 0;
        const colH =
          m.collected > 0
            ? Math.max(3, Math.round((m.collected / max) * 100))
            : 0;
        return (
          <div key={m.month} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div
              className="flex h-40 w-full items-end justify-center gap-0.5"
              title={`${monthLabel(m.month, t)} — ${t("reports.legendDue")}: ${formatDzd(
                m.totalDue
              )} | ${t("reports.legendCollected")}: ${formatDzd(m.collected)}`}
            >
              <div
                className="w-2.5 rounded-t bg-[var(--color-primary-600)] opacity-50 sm:w-3"
                style={{ height: `${dueH}%` }}
              />
              <div
                className="w-2.5 rounded-t bg-[var(--color-success-600)] sm:w-3"
                style={{ height: `${colH}%` }}
              />
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">{m.month}</span>
          </div>
        );
      })}
    </div>
  );
}

function ChartLegend({
  items,
}: {
  items: { color: string; label: string }[];
}) {
  return (
    <div className="flex items-center gap-4">
      {items.map((i) => (
        <div
          key={i.label}
          className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]"
        >
          <span className={"h-2.5 w-2.5 rounded-full " + i.color} />
          <span>{i.label}</span>
        </div>
      ))}
    </div>
  );
}

// شرح مبسط تحت الجداول — يوضّح معنى الأعمدة والقيم المهمة للمستخدم
function TableHint({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  );
}

// هيكل تحميل موحّد للأقسام
function SectionSkeleton({ rows }: { rows: number }) {
  return (
    <Card>
      <CardContent>
        <div className="space-y-2">
          {Array.from({ length: rows }, (_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse-soft rounded-xl bg-[var(--bg-hover)]"
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Helpers
// ============================================================

// ميتاداتا أسوأ حالة — تسمية ولون الشارة (يستعملها "المتأخرات حسب
// الزبون" و"المتوقفون عن الدفع" — كانت مكررة حرفيًا في القسمين)
function severityMeta(t: ReturnType<typeof useTranslation>["t"]): Record<
  ReceivableSeverity,
  { label: string; className: string }
> {
  return {
    account_closed: {
      label: t("reports.status.account_closed"),
      className: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
    },
    opposition: {
      label: t("reports.status.opposition"),
      className: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
    },
    rejected: {
      label: t("reports.status.rejected"),
      className: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
    },
    missed: {
      label: t("reports.status.pending"),
      className: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
    },
  };
}

// ميتاداتا حالات القسط — أيقونة/تسمية/لون الشريط
function statusMeta(t: ReturnType<typeof useTranslation>["t"]): Record<
  string,
  { icon: React.ReactNode; label: string; bar: string }
> {
  return {
    deducted: {
      icon: <CheckCircle2 className="h-4 w-4 text-[var(--color-success-600)]" />,
      label: t("reports.status.deducted"),
      bar: "bg-[var(--color-success-600)]",
    },
    manual_paid: {
      icon: <Banknote className="h-4 w-4 text-[var(--color-success-600)]" />,
      label: t("reports.status.manual_paid"),
      bar: "bg-[var(--color-success-600)]",
    },
    pending: {
      icon: <Clock className="h-4 w-4 text-[var(--color-warning-600)]" />,
      label: t("reports.status.pending"),
      bar: "bg-[var(--color-warning-600)]",
    },
    rejected: {
      icon: <XCircle className="h-4 w-4 text-[var(--color-danger-600)]" />,
      label: t("reports.status.rejected"),
      bar: "bg-[var(--color-danger-600)]",
    },
    opposition: {
      icon: <ShieldAlert className="h-4 w-4 text-[var(--color-warning-600)]" />,
      label: t("reports.status.opposition"),
      bar: "bg-[var(--color-warning-600)]",
    },
    account_closed: {
      icon: <UserX className="h-4 w-4 text-[var(--color-danger-600)]" />,
      label: t("reports.status.account_closed"),
      bar: "bg-[var(--color-danger-600)]",
    },
  };
}

// لون نسبة التحصيل حسب الأداء
function rateColor(rate: number): string {
  if (rate >= 80) return "text-[var(--color-success-600)]";
  if (rate >= 50) return "text-[var(--color-warning-600)]";
  return "text-[var(--color-danger-600)]";
}

// "1-30" → 1، "90+" → 4 (لمفاتيح i18n)
function bucketIndex(bucket: string): number {
  switch (bucket) {
    case "1-30":
      return 1;
    case "31-60":
      return 2;
    case "61-90":
      return 3;
    default:
      return 4;
  }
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