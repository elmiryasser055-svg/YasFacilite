// frontend/src/pages/DebitsPage.tsx
// YasFacilite — صفحة الاقتطاعات الشهرية (F4).
// قلب الدورة الشهرية: عرض أقساط شهر+سنة+فئة، تصدير ETAT BALAYAGE،
// استيراد RETOUR، تحديث حالات الأقساط يدويًا.
//
// قنوات IPC:
//   - debits:getMonthly          → أقساط شهر (paginated)
//   - debits:exportBalayage        → تصدير xlsx (dialog.showSaveDialog داخليًا)
//   - debits:importRetour          → استيراد ملف RETOUR (يحتاج filePath)
//   - dialog:openRetourFile        → حوار اختيار ملف RETOUR (يُرجع المسار)
//   - debits:updateStatus          → تحديث حالة قسط يدويًا
//
// الصلاحيات: debits.exportBalayage / debits.importRetour
// الرؤية (getMonthly/updateStatus) لكل الأدوار.

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  CalendarClock,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Banknote,
  Receipt,
  TrendingUp,
  ChevronDown,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Label,
  Select,
  DataTable,
  Modal,
  Badge,
  Card,
  CardContent,
  type Column,
  type SelectOption,
} from "../components/ui";
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
  useCan,
} from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import type { Installment, InstallmentStatus, JourPrel } from "../types";

// ============================================================
// Constants
// ============================================================
const PAGE_SIZE = 50;
const STATUS_OPTIONS: InstallmentStatus[] = [
  "pending",
  "deducted",
  "rejected",
  "opposition",
  "account_closed",
  "manual_paid",
];

// ============================================================
// Page — DebitsPage
// ============================================================
export function DebitsPage() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";

  // صلاحيات
  const canExport = useCan("debits.exportBalayage");
  const canImport = useCan("debits.importRetour");

  // فلترة الشهر/السنة/الفئة — قيم افتراضية: الشهر الحالي
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [month, setMonth] = useState<number>(currentMonth);
  const [year, setYear] = useState<number>(currentYear);
  const [jourPrel, setJourPrel] = useState<JourPrel>(10);
  const [page, setPage] = useState(1);

  // إعادة الترقيم عند تغيير الفلترة
  useEffect(() => {
    setPage(1);
  }, [month, year, jourPrel]);

  // مفتاح الكاش يتضمن كل الفلترة
  const cacheKey = `debits:getMonthly:${year}:${month}:${jourPrel}:${page}`;

  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "debits:getMonthly",
    { month, year, jourPrel, page, pageSize: PAGE_SIZE },
    { cacheKey }
  );

  const items = data?.items ?? [];

  // إحصائيات محسوبة client-side من items الحالية
  const stats = useMemo(() => computeStats(items), [items]);

  // ============================================================
  // Mutations
  // ============================================================
  // تصدير BALAYAGE
  const exportMutation = useIpcMutation("debits:exportBalayage", {
    onSuccess: (res) => {
      toast.success(t("debits.exportSuccess", { count: res.rowCount }));
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // فتح حوار اختيار ملف RETOUR
  const openRetourMutation = useIpcMutation("dialog:openRetourFile", {
    onError: (err) => toast.error(translateError(err, t)),
  });

  // استيراد RETOUR
  const importMutation = useIpcMutation("debits:importRetour", {
    onSuccess: (res) => {
      setImportSummary(res);
      toast.success(t("debits.importSuccess"));
      // إعادة جلب الأقساط بعد الاستيراد (الحالات تغيّرت)
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}:${jourPrel}`);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // تحديث حالة قسط
  const updateStatusMutation = useIpcMutation("debits:updateStatus", {
    onSuccess: () => {
      toast.success(t("debits.updateStatus"));
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}:${jourPrel}`);
      setStatusEditTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // نافذة تحديث الحالة
  const [statusEditTarget, setStatusEditTarget] = useState<Installment | null>(null);
  // ملخص استيراد RETOUR
  const [importSummary, setImportSummary] = useState<RetourImportSummary | null>(null);

  // ============================================================
  // Handlers
  // ============================================================
  async function handleExport() {
    await exportMutation.mutateAsync({ month, year, jourPrel });
  }

  async function handleImportRetour() {
    // 1. فتح حوار اختيار الملف (mutateAsync قد يُرجع undefined عند الفشل)
    const fileResult = await openRetourMutation.mutateAsync(undefined as never);
    if (!fileResult || !fileResult.filePath) return; // أُلغي الحوار أو فشل

    // 2. تأكيد قبل الاستيراد (يعدّل قاعدة البيانات)
    setPendingImportPath(fileResult.filePath);
  }

  // حالة تأكيد الاستيراد (نستعمل Modal بسيط بدل ConfirmDialog لرسالة أوضح)
  const [pendingImportPath, setPendingImportPath] = useState<string | null>(null);

  async function confirmImport() {
    if (!pendingImportPath) return;
    await importMutation.mutateAsync({ filePath: pendingImportPath });
    setPendingImportPath(null);
  }

  // ============================================================
  // خيارات الفلترة
  // ============================================================
  const monthOptions: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: monthLabel(i + 1, t),
  }));

  const yearOptions: SelectOption[] = Array.from({ length: 5 }, (_, i) => {
    const y = currentYear - 2 + i;
    return { value: y, label: String(y) };
  });

  // ============================================================
  // Render
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("debits.title")}
        description={`${monthLabel(month, t)} ${year} — ${jourPrel === 10 ? t("debits.jourPrel10") : t("debits.jourPrel30")}`}
        icon={<CalendarClock className="h-5 w-5" />}
        actions={
          <>
            {canExport && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={handleExport}
                isLoading={exportMutation.isLoading}
                disabled={exportMutation.isLoading}
              >
                {t("debits.exportBalayage")}
              </Button>
            )}
            {canImport && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Upload className="h-4 w-4" />}
                onClick={handleImportRetour}
                isLoading={openRetourMutation.isLoading || importMutation.isLoading}
                disabled={openRetourMutation.isLoading || importMutation.isLoading}
              >
                {t("debits.importRetour")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => refetch()}
              isLoading={isFetching && !isLoading}
            >
              {t("common.refresh")}
            </Button>
          </>
        }
      />

      {/* شريط فلترة الشهر/السنة/الفئة */}
      <Card>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label>{t("debits.month")}</Label>
              <Select
                options={monthOptions}
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>{t("debits.year")}</Label>
              <Select
                options={yearOptions}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>{t("debits.jourPrel10").replace("10", "")}/{t("debits.jourPrel30").replace("30", "")}</Label>
              <Select
                options={[
                  { value: 10, label: t("debits.jourPrel10") },
                  { value: 30, label: t("debits.jourPrel30") },
                ]}
                value={jourPrel}
                onChange={(e) => setJourPrel(Number(e.target.value) as JourPrel)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* بطاقات إحصائية */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard
          icon={<Receipt className="h-4 w-4" />}
          label={t("debits.installments")}
          value={String(stats.total)}
          color="blue"
        />
        <StatCard
          icon={<Banknote className="h-4 w-4" />}
          label={t("common.total")}
          value={formatDzd(stats.totalAmount)}
          color="blue"
        />
        <StatCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label={t("debits.status.deducted")}
          value={String(stats.deducted)}
          color="green"
        />
        <StatCard
          icon={<CalendarClock className="h-4 w-4" />}
          label={t("debits.status.pending")}
          value={String(stats.pending)}
          color="amber"
        />
        <StatCard
          icon={<XCircle className="h-4 w-4" />}
          label={t("debits.status.rejected")}
          value={String(stats.rejected)}
          color="red"
        />
        <StatCard
          icon={<AlertTriangle className="h-4 w-4" />}
          label={`${t("debits.status.opposition")}/${t("debits.status.account_closed")}`}
          value={String(stats.opposition + stats.accountClosed)}
          color="coral"
        />
      </div>

      {/* جدول الأقساط */}
      <DebitsTable
        items={items}
        isLoading={isLoading}
        total={data?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        totalPages={data?.totalPages ?? 1}
        onPageChange={setPage}
        onEditStatus={setStatusEditTarget}
      />

      {error && (
        <p className="text-sm text-[var(--color-danger-600)]">{translateError(error, t)}</p>
      )}

      {/* نافذة تحديث حالة قسط */}
      {statusEditTarget && (
        <UpdateStatusModal
          installment={statusEditTarget}
          isLoading={updateStatusMutation.isLoading}
          onClose={() => setStatusEditTarget(null)}
          onConfirm={async (status) => {
            await updateStatusMutation.mutateAsync({
              installmentId: statusEditTarget.id,
              status,
            });
          }}
        />
      )}

      {/* تأكيد استيراد RETOUR */}
      <Modal
        open={pendingImportPath !== null}
        onClose={() => setPendingImportPath(null)}
        size="sm"
        title={t("debits.importRetour")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPendingImportPath(null)}
              disabled={importMutation.isLoading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={confirmImport}
              isLoading={importMutation.isLoading}
              disabled={importMutation.isLoading}
            >
              {t("common.confirm")}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <p className="text-sm text-[var(--text-primary)]">
            {t("debits.selectRetourFile")}
          </p>
          {pendingImportPath && (
            <p className="break-all rounded-lg bg-[var(--bg-hover)] p-2 font-mono text-xs text-[var(--text-secondary)]">
              {pendingImportPath}
            </p>
          )}
          <p className="text-xs text-[var(--text-muted)]">
            {t("debits.importSummary")}
          </p>
        </div>
      </Modal>

      {/* ملخص استيراد RETOUR */}
      {importSummary && (
        <RetourSummaryModal
          summary={importSummary}
          onClose={() => setImportSummary(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// جدول الأقساط
// ============================================================
function DebitsTable({
  items,
  isLoading,
  total,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onEditStatus,
}: {
  items: Installment[];
  isLoading: boolean;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onEditStatus: (inst: Installment) => void;
}) {
  const { t } = useTranslation();

  const columns: Column<Installment>[] = [
    {
      key: "customer",
      header: t("debits.customer"),
      sortValue: (i) => i.customerNameSnapshot,
      render: (i) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-[var(--text-primary)]">
            {i.customerNameSnapshot}
          </p>
          <p className="font-mono text-xs text-[var(--text-muted)]">
            {i.reference}
          </p>
        </div>
      ),
    },
    {
      key: "ccp",
      header: t("debits.ccp"),
      sortValue: (i) => i.customerCcpSnapshot,
      render: (i) => (
        <div className="font-mono text-sm">
          <span className="text-[var(--text-primary)]">{i.customerCcpSnapshot}</span>
          <span className="mx-1 text-[var(--text-muted)]">/</span>
          <span className="text-[var(--text-muted)]">{i.customerCcpKeySnapshot}</span>
        </div>
      ),
    },
    {
      key: "amount",
      header: t("debits.amount"),
      sortValue: (i) => i.amount,
      align: "end",
      render: (i) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(i.amount)}
        </span>
      ),
    },
    {
      key: "dueDate",
      header: t("debits.dueDate"),
      sortValue: (i) => i.dueDate,
      render: (i) => (
        <span className="font-mono text-sm text-[var(--text-secondary)]">
          {formatDate(i.dueDate)}
        </span>
      ),
    },
    {
      key: "sortOrder",
      header: "#",
      align: "center",
      render: (i) => (
        <span className="text-xs text-[var(--text-muted)]">{i.sortOrder}</span>
      ),
    },
    {
      key: "status",
      header: t("debits.statusLabel"),
      sortValue: (i) => i.status,
      render: (i) => <StatusBadge status={i.status} />,
    },
  ];

  return (
    <DataTable<Installment>
      columns={columns}
      rows={items}
      rowKey={(i) => i.id}
      isLoading={isLoading}
      loadingRows={8}
      emptyTitle={t("debits.noInstallments")}
      emptyDescription={t("debits.month")}
      emptyIcon={<CalendarClock className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <TrendingUp className="h-4 w-4" />
          <span>
            {total} {t("debits.installments")}
          </span>
        </div>
      }
      rowActions={(inst) => (
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ChevronDown className="h-3.5 w-3.5" />}
          onClick={() => onEditStatus(inst)}
        >
          {t("debits.updateStatus")}
        </Button>
      )}
      pagination={
        total > 0
          ? {
              page,
              pageSize,
              total,
              totalPages,
              onPageChange,
            }
          : undefined
      }
    />
  );
}

// ============================================================
// نافذة تحديث حالة قسط
// ============================================================
function UpdateStatusModal({
  installment,
  isLoading,
  onClose,
  onConfirm,
}: {
  installment: Installment;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (status: InstallmentStatus) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<InstallmentStatus>(installment.status);

  const statusOptions: SelectOption[] = STATUS_OPTIONS.map((s) => ({
    value: s,
    label: t(`debits.status.${s}` as never),
  }));

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={t("debits.updateStatus")}
      description={`${installment.customerNameSnapshot} — ${installment.reference}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => onConfirm(status)}
            isLoading={isLoading}
            disabled={isLoading || status === installment.status}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* معلومات القسط */}
        <div className="rounded-lg bg-[var(--bg-hover)] p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">{t("debits.amount")}</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatDzd(installment.amount)}
            </span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-[var(--text-muted)]">{t("debits.dueDate")}</span>
            <span className="font-mono text-[var(--text-secondary)]">
              {formatDate(installment.dueDate)}
            </span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-[var(--text-muted)]">{t("debits.statusLabel")}</span>
            <StatusBadge status={installment.status} />
          </div>
        </div>

        {/* اختيار الحالة الجديدة */}
        <div>
          <Label required>{t("debits.statusLabel")}</Label>
          <Select
            options={statusOptions}
            value={status}
            onChange={(e) => setStatus(e.target.value as InstallmentStatus)}
          />
        </div>

        {/* معاينة الحالة الجديدة */}
        <div className="flex items-center justify-between rounded-lg border border-[var(--border-light)] p-3">
          <span className="text-sm text-[var(--text-muted)]">
            {t("common.new")}: 
          </span>
          <StatusBadge status={status} />
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// ملخص استيراد RETOUR
// ============================================================
interface RetourImportSummary {
  matched: number;
  deducted: number;
  accountClosed: number;
  opposition: number;
  rejected: number;
  unmatched: number;
  parseErrors: number;
}

function RetourSummaryModal({
  summary,
  onClose,
}: {
  summary: RetourImportSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const rows: Array<{ label: string; value: number; color: string }> = [
    { label: t("debits.importMatched"), value: summary.matched, color: "blue" },
    { label: t("debits.importDeducted"), value: summary.deducted, color: "green" },
    { label: t("debits.importRejected"), value: summary.rejected, color: "red" },
    { label: t("debits.importOpposition"), value: summary.opposition, color: "coral" },
    { label: t("debits.importAccountClosed"), value: summary.accountClosed, color: "amber" },
    { label: t("debits.importUnmatched"), value: summary.unmatched, color: "gray" },
    { label: t("debits.importErrors"), value: summary.parseErrors, color: "red" },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t("debits.importSummary")}
      footer={
        <Button onClick={onClose}>{t("common.close")}</Button>
      }
    >
      <div className="space-y-2">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between rounded-lg bg-[var(--bg-hover)] px-4 py-2.5"
          >
            <span className="text-sm text-[var(--text-secondary)]">{r.label}</span>
            <span
              className={
                "text-lg font-bold " +
                (r.color === "green"
                  ? "text-[var(--color-success-600)]"
                  : r.color === "red"
                  ? "text-[var(--color-danger-600)]"
                  : r.color === "amber" || r.color === "coral"
                  ? "text-[var(--color-warning-600)]"
                  : "text-[var(--text-primary)]")
              }
            >
              {r.value}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ============================================================
// Helpers
// ============================================================

// بطاقة إحصائية مدمجة
function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: "blue" | "green" | "amber" | "red" | "coral";
}) {
  const colorClass = {
    blue: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
    green: "text-[var(--color-success-600)] bg-[var(--color-success-100)]",
    amber: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
    red: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
    coral: "text-[var(--color-danger-600)] bg-[var(--color-warning-100)]",
  }[color];

  return (
    <Card>
      <CardContent className="!pt-0">
        <div className="flex items-center gap-3">
          <div className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-lg " + colorClass}>
            {icon}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
            <p className="truncate text-lg font-bold text-[var(--text-primary)]">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// شارة حالة القسط
function StatusBadge({ status }: { status: InstallmentStatus }) {
  const { t } = useTranslation();
  const colorMap: Record<InstallmentStatus, "green" | "blue" | "amber" | "red" | "coral"> = {
    pending: "amber",
    deducted: "green",
    rejected: "red",
    opposition: "coral",
    account_closed: "red",
    manual_paid: "blue",
  };
  return <Badge color={colorMap[status]}>{t(`debits.status.${status}` as never)}</Badge>;
}

// يحسب الإحصائيات من قائمة الأقساط
function computeStats(items: Installment[]) {
  const s = {
    total: items.length,
    totalAmount: 0,
    deducted: 0,
    pending: 0,
    rejected: 0,
    opposition: 0,
    accountClosed: 0,
    manualPaid: 0,
  };
  for (const i of items) {
    s.totalAmount += i.amount;
    if (i.status === "deducted") s.deducted++;
    else if (i.status === "pending") s.pending++;
    else if (i.status === "rejected") s.rejected++;
    else if (i.status === "opposition") s.opposition++;
    else if (i.status === "account_closed") s.accountClosed++;
    else if (i.status === "manual_paid") s.manualPaid++;
  }
  return s;
}

// تسمية الشهر بالعربية/الفرنسية
function monthLabel(month: number, t: ReturnType<typeof useTranslation>["t"]): string {
  const isFr = t("debits.month") === "Mois";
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

// يترجم رسالة خطأ من الـ backend
function translateError(
  err: string | Error,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : err;
  if (!msg) return t("errors.unknown");
  if (msg.startsWith("validation.") || msg.startsWith("debits.") || msg.startsWith("contracts.")) {
    return t(msg as never) ?? msg;
  }
  return msg;
}
