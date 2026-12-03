// frontend/src/pages/reports/collectionSections.tsx
// أقسام التقارير الجديدة: التحصيل / المتأخرات / الزبائن الخطرة
// ملف جديد مستقل — التعديل الوحيد على ReportsPage.tsx هو الاستيراد + مدخلات التبويبات

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next"; // ← إن كانت الترجمة لديك عبر hook آخر بدّل هذا السطر
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Button,
  Card,
  CardContent,
  DataTable,
  EmptyState,
  Label,
  Select,
} from "../../components/ui";
import type { Column, SelectOption } from "../../components/ui";
import { useIpcQuery } from "../../hooks";
import { formatDzd, formatDate } from "../../lib/format";
import type {
  AgingBucket,
  AgingBucketKey,
  CustomerReceivable,
  ReceivableSeverity,
  RiskCustomerStat,
} from "../../types/ipc";

// ============================================================
// مكونات مساعدة محلية
// ============================================================

type CardColor = "primary" | "success" | "warning" | "danger";

const cardTone: Record<CardColor, string> = {
  primary: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
  success: "text-[var(--color-success-600)] bg-[var(--color-success-100)]",
  warning: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
  danger: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
};

// بطاقة إحصائية — نفس أسلوب SummaryCard في صفحتك
// (إن أردت استخدامها هي نفسها: صدّرها من ReportsPage واستبدل استيرادها هنا)
function SectionCard({
  icon,
  label,
  value,
  color,
}: {
  icon: string;
  label: string;
  value: string;
  color: CardColor;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-[var(--color-neutral-200)] p-4">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-semibold ${cardTone[color]}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs opacity-70">{label}</p>
        <p className="truncate text-lg font-bold">{value}</p>
      </div>
    </div>
  );
}

// أسماء الأشهر بالأسلوب الجزائري — نفس منطق monthLabel في صفحتك
const MONTHS_AR = [
  "جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان",
  "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];
const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function monthName(month: number, t: (k: string) => string): string {
  return t("reports.month") === "Mois" ? MONTHS_FR[month - 1] : MONTHS_AR[month - 1];
}

function toIsoDate(d: Date): string {
  return [
    String(d.getFullYear()),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

function compactDzd(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

// فلتر موحّد — نقطة تكييف واحدة إن كان API الـ Select لديك مختلفًا
function LabeledSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Select value={value} onChange={onChange} options={options} />
    </div>
  );
}

// ============================================================
// قسم التحصيل — إحصائيات شهر + اتجاه السنة
// ============================================================
export function CollectionSection() {
  const { t } = useTranslation();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [jourPrel, setJourPrel] = useState<"all" | "10" | "30">("all");
  const jp = jourPrel === "all" ? undefined : (Number(jourPrel) as 10 | 30);

  const { data: stats } = useIpcQuery(
    "reports:getCollectionStats",
    { month, year, jourPrel: jp },
    { cacheKey: `reports:getCollectionStats:${year}:${month}:${jourPrel}` },
  );
  const { data: trend } = useIpcQuery(
    "reports:getCollectionTrend",
    { year, jourPrel: jp },
    { cacheKey: `reports:getCollectionTrend:${year}:${jourPrel}` },
  );

  const monthOptions: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthName(i + 1, t),
  }));
  const yearOptions = Array.from({ length: 6 }, (_, i) => {
    const y = now.getFullYear() - 3 + i;
    return { value: String(y), label: String(y) };
  });
  const jourPrelOptions: SelectOption[] = [
    { value: "all", label: t("reports.collection.allCategories") },
    { value: "10", label: "10" },
    { value: "30", label: "30" },
  ];

  const trendData = useMemo(
    () => (trend?.points ?? []).map((p) => ({ ...p, label: monthName(p.month, t) })),
    [trend, t],
  );

  const blockedAmount = stats
    ? stats.amounts.rejected + stats.amounts.opposition + stats.amounts.accountClosed
    : 0;
  const blockedCount = stats
    ? stats.counts.rejected + stats.counts.opposition + stats.counts.accountClosed
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <LabeledSelect
          label={t("reports.month")}
          value={String(month)}
          onChange={(v) => setMonth(Number(v))}
          options={monthOptions}
        />
        <LabeledSelect
          label={t("reports.year")}
          value={String(year)}
          onChange={(v) => setYear(Number(v))}
          options={yearOptions}
        />
        <LabeledSelect
          label={t("reports.collection.jourPrelLabel")}
          value={jourPrel}
          onChange={(v) => setJourPrel(v as "all" | "10" | "30")}
          options={jourPrelOptions}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SectionCard icon="%" label={t("reports.collection.rate")}
          value={`${stats?.collectionRate ?? 0}%`} color="success" />
        <SectionCard icon="+" label={t("reports.collection.collected")}
          value={formatDzd(stats?.collectedAmount ?? 0)} color="primary" />
        <SectionCard icon="=" label={t("reports.collection.due")}
          value={formatDzd(stats?.totalDue ?? 0)} color="primary" />
        <SectionCard icon="x" label={t("reports.collection.blocked")}
          value={`${blockedCount} · ${formatDzd(blockedAmount)}`} color="danger" />
        <SectionCard icon="x" label={t("reports.collection.rejected")}
          value={`${stats?.counts.rejected ?? 0} · ${formatDzd(stats?.amounts.rejected ?? 0)}`} color="danger" />
        <SectionCard icon="x" label={t("reports.collection.opposition")}
          value={`${stats?.counts.opposition ?? 0} · ${formatDzd(stats?.amounts.opposition ?? 0)}`} color="warning" />
        <SectionCard icon="x" label={t("reports.collection.accountClosed")}
          value={`${stats?.counts.accountClosed ?? 0} · ${formatDzd(stats?.amounts.accountClosed ?? 0)}`} color="danger" />
        <SectionCard icon="~" label={t("reports.collection.pending")}
          value={`${stats?.counts.pending ?? 0} · ${formatDzd(stats?.amounts.pending ?? 0)}`} color="warning" />
      </div>

      <Card>
        <CardContent>
          <h3 className="mb-3 text-sm font-medium">{t("reports.trend.title")}</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" />
              {/* reversed + orientation right: مناسبان للعربية — احذفهما إن أزعجاك في الفرنسية */}
              <XAxis dataKey="label" reversed />
              <YAxis orientation="right" width={54} tickFormatter={compactDzd} />
              <Tooltip formatter={(value) => formatDzd(Number(value))} />
              <Legend />
              <Bar dataKey="due" name={t("reports.trend.due")} fill="var(--color-primary-600)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="collected" name={t("reports.trend.collected")} fill="var(--color-success-600)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="blocked" name={t("reports.trend.blocked")} fill="var(--color-danger-600)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-2 text-xs opacity-60">{t("reports.trend.hint")}</p>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// قسم المتأخرات — إجماليات + أعمار الديون
// ============================================================
export function OutstandingSection() {
  const { t } = useTranslation();
  const asOf = useMemo(() => toIsoDate(new Date()), []);
  const { data: r } = useIpcQuery(
    "reports:getOutstanding",
    { asOf },
    { cacheKey: `reports:getOutstanding:${asOf}` },
  );

  const bucketLabel: Record<AgingBucketKey, string> = {
    "1-30": t("reports.outstanding.b1"),
    "31-60": t("reports.outstanding.b2"),
    "61-90": t("reports.outstanding.b3"),
    "90+": t("reports.outstanding.b4"),
  };

  const agingColumns: Column<AgingBucket>[] = [
    { key: "bucket", header: t("reports.outstanding.bucket"), render: (row) => bucketLabel[row.bucket] },
    { key: "count", header: t("reports.outstanding.count") },
    { key: "amount", header: t("reports.outstanding.amount"), render: (row) => formatDzd(row.amount) },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SectionCard icon="!" label={t("reports.outstanding.total")}
          value={formatDzd(r?.totalOutstanding ?? 0)} color="danger" />
        <SectionCard icon="x" label={t("reports.outstanding.blocked")}
          value={`${r?.blockedCount ?? 0} · ${formatDzd(r?.blockedAmount ?? 0)}`} color="danger" />
        <SectionCard icon="?" label={t("reports.outstanding.missed")}
          value={`${r?.missedCount ?? 0} · ${formatDzd(r?.missedAmount ?? 0)}`} color="warning" />
        <SectionCard icon=">" label={t("reports.outstanding.upcoming")}
          value={`${r?.upcomingCount ?? 0} · ${formatDzd(r?.upcomingAmount ?? 0)}`} color="primary" />
      </div>

      <Card>
        <CardContent>
          <h3 className="mb-3 text-sm font-medium">{t("reports.outstanding.aging")}</h3>
          <DataTable data={r?.aging ?? []} columns={agingColumns} rowKey={(row) => row.bucket} />
          {r?.oldestDueDate && (
            <p className="mt-2 text-xs opacity-60">
              {t("reports.outstanding.oldest")}: {formatDate(r.oldestDueDate)}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================
// المتأخرات حسب الزبون — جدول مقسّم صفحات
// ============================================================
export function ReceivablesByCustomerSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const { data } = useIpcQuery(
    "reports:getReceivablesByCustomer",
    { page, pageSize },
    { cacheKey: `reports:getReceivablesByCustomer:${page}` },
  );

  const severityMeta: Record<ReceivableSeverity, { label: string; className: string }> = {
    account_closed: {
      label: t("reports.severity.account_closed"),
      className: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
    },
    opposition: {
      label: t("reports.severity.opposition"),
      className: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
    },
    rejected: {
      label: t("reports.severity.rejected"),
      className: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
    },
    missed: {
      label: t("reports.severity.missed"),
      className: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
    },
  };

  const columns: Column<CustomerReceivable>[] = [
    { key: "customerName", header: t("reports.receivables.customer") },
    { key: "ccp", header: t("reports.receivables.ccp"), render: (row) => `${row.ccp} / ${row.ccpKey}` },
    {
      key: "worstSeverity",
      header: t("reports.receivables.severity"),
      render: (row) => (
        <span className={`rounded px-2 py-0.5 text-xs ${severityMeta[row.worstSeverity].className}`}>
          {severityMeta[row.worstSeverity].label}
        </span>
      ),
    },
    { key: "totalCount", header: t("reports.receivables.count") },
    { key: "totalAmount", header: t("reports.receivables.amount"), render: (row) => formatDzd(row.totalAmount) },
    {
      key: "oldestDueDate",
      header: t("reports.receivables.oldest"),
      render: (row) => (row.oldestDueDate ? formatDate(row.oldestDueDate) : "-"),
    },
  ];

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">{t("reports.receivables.title")}</h3>
      <DataTable
        data={data?.items ?? []}
        columns={columns}
        rowKey={(row) => String(row.customerId)}
        emptyState={<EmptyState title={t("reports.receivables.empty")} />}
      />
      <div className="flex items-center justify-between">
        <Button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
          {t("reports.common.prev")}
        </Button>
        <span className="text-sm">{page} / {data?.totalPages ?? 1}</span>
        <Button
          onClick={() => setPage((p) => Math.min(data?.totalPages ?? 1, p + 1))}
          disabled={page >= (data?.totalPages ?? 1)}
        >
          {t("reports.common.next")}
        </Button>
      </div>
    </div>
  );
}

// ============================================================
// الزبائن الخطرة — فلتر فترة + جدول مرتب حسب الخطورة
// ============================================================
export function RiskCustomersSection() {
  const { t } = useTranslation();
  const [months, setMonths] = useState<"1" | "3" | "6" | "12">("3");
  const { data } = useIpcQuery(
    "reports:getRiskCustomers",
    { months: Number(months) },
    { cacheKey: `reports:getRiskCustomers:${months}` },
  );

  const monthsOptions: SelectOption[] = [
    { value: "1", label: `1 ${t("reports.risk.monthsUnit")}` },
    { value: "3", label: `3 ${t("reports.risk.monthsUnit")}` },
    { value: "6", label: `6 ${t("reports.risk.monthsUnit")}` },
    { value: "12", label: `12 ${t("reports.risk.monthsUnit")}` },
  ];

  const columns: Column<RiskCustomerStat>[] = [
    { key: "customerName", header: t("reports.receivables.customer") },
    { key: "ccp", header: t("reports.receivables.ccp"), render: (row) => `${row.ccp} / ${row.ccpKey}` },
    { key: "accountClosedCount", header: t("reports.severity.account_closed"), render: (row) => row.accountClosedCount || "-" },
    { key: "oppositionCount", header: t("reports.severity.opposition"), render: (row) => row.oppositionCount || "-" },
    { key: "rejectedCount", header: t("reports.severity.rejected"), render: (row) => row.rejectedCount || "-" },
    { key: "blockedAmount", header: t("reports.risk.blocked"), render: (row) => formatDzd(row.blockedAmount) },
    {
      key: "lastIncidentDate",
      header: t("reports.risk.lastIncident"),
      render: (row) => (row.lastIncidentDate ? formatDate(row.lastIncidentDate) : "-"),
    },
  ];

  return (
    <div className="space-y-3">
      <LabeledSelect
        label={t("reports.risk.window")}
        value={months}
        onChange={(v) => setMonths(v as "1" | "3" | "6" | "12")}
        options={monthsOptions}
      />
      <DataTable
        data={data ?? []}
        columns={columns}
        rowKey={(row) => String(row.customerId)}
        emptyState={<EmptyState title={t("reports.risk.empty")} />}
      />
    </div>
  );
}