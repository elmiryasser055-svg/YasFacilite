// frontend/src/pages/PaymentsPage.tsx
// YasFacilite — صفحة الدفعات النقدية (F5) — مع تخصيص الدفع للعقود.
//
// المسار (ثلاث طبقات):
//   1) بحث الزبائن → اختيار الزبون
//   2) عقود الزبون: كل بند (FP...) مع عدد الأقساط المحصّلة والمتبقي
//      والمدفوع — محسوبة من الأقساط بنفس تعريف التقارير
//   3) أسطر أشهر الدفع للبند المختار: حالة كل شهر قابلة للتعديل
//      (debits:updateStatus) + تسجيل دفعة مخصصة لقسط بعينه
//
// لماذا التخصيص مهم؟ التقارير (الملخص الشهري / اتجاه السنة / المتأخرات /
// المتوقفون عن الدفع) تحسب التحصيل من حالة الأقساط (deducted +
// manual_paid) ولا تقرأ جدول payments — الدفعة المخصصة لقسط تعلّمه
// manual_paid فتُخصم من الديون وتنعكس فورًا في كل أرقام التقارير.
// الدفعة العامة (بدون قسط) تُسجل للسجل فقط ولا تُخصم من الديون —
// تُعرض بتحذير واضح عند إنشائها وبعمود «مرتبط بـ» في السجل.
//
// قنوات IPC:
//   - customers:search              → اختيار الزبون
//   - payments:getCustomerContracts → عقود الزبون + المتبقي + أسطر الأشهر
//   - payments:getByCustomer        → سجل دفعات الزبون
//   - payments:create               → إنشاء دفعة (مع تخصيص اختياري)
//   - debits:updateStatus           → تعديل حالة القسط يدويًا
//
// الصلاحيات: payments.create (زر دفعة جديدة)، payments.view (الرؤية).

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import {
  Wallet,
  Plus,
  Search,
  ArrowRight,
  ArrowLeft,
  User,
  Receipt,
  Banknote,
  FileText,
  ListChecks,
  CheckCircle2,
  AlertTriangle,
  Info,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Input,
  Label,
  FieldError,
  Textarea,
  Select,
  DataTable,
  Modal,
  Badge,
  Card,
  CardContent,
  EmptyState,
  type Column,
  type SelectOption,
} from "../components/ui";
import { useIpcQuery, useIpcMutation, useDebounce, useCan } from "../hooks";
import i18n from "../i18n";
import { formatDzd, formatDate, getInstallmentStatusMeta } from "../lib/format";
import { todayIso } from "../lib/date";
import type {
  Customer,
  Payment,
  PaymentMethod,
  InstallmentStatus,
  InstallmentOverview,
  ContractItemOverview,
  ContractOverview,
  CustomerContractsOverview,
} from "../types";

// ============================================================
// Constants
// ============================================================
const CUSTOMER_PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
const PAYMENT_METHODS: PaymentMethod[] = ["cash", "check", "transfer", "other"];

// الحالات المحصّلة — نفس تعريف reports.service.ts (COLLECTED_STATUSES)
const COLLECTED_STATUSES: InstallmentStatus[] = ["deducted", "manual_paid"];
// الحالات غير المحصّلة — القسط المرشّح لتخصيص دفعة
const UNPAID_STATUSES: InstallmentStatus[] = [
  "pending",
  "rejected",
  "opposition",
  "account_closed",
];
// الحالات القابلة للضبط اليدوي — "split" غير مضبوطة يدويًا أبدًا
// (تُدار حصريًا عبر debits:splitInstallment / debits:unsplitInstallment)
const EDITABLE_STATUSES: InstallmentStatus[] = [
  "pending",
  "deducted",
  "manual_paid",
  "rejected",
  "opposition",
  "account_closed",
];

// مقارنة مبالغ على السنتيم — مطابقة لمنطق payments.service.ts
function sameAmount(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}

// ============================================================
// Page
// ============================================================
export function PaymentsPage() {
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  if (!selectedCustomer) {
    return <CustomerPicker onSelect={(c) => setSelectedCustomer(c)} />;
  }

  return (
    <CustomerWorkspace
      customer={selectedCustomer}
      onBack={() => setSelectedCustomer(null)}
    />
  );
}

// ============================================================
// الطبقة 1: بحث الزبائن
// ============================================================
function CustomerPicker({ onSelect }: { onSelect: (c: Customer) => void }) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  const { data, isLoading, isFetching, refetch } = useIpcQuery(
    "customers:search",
    { query: debouncedQuery, page, pageSize: CUSTOMER_PAGE_SIZE },
    { cacheKey: `payments:cust-search:${debouncedQuery}:${page}` }
  );

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: t("customers.fullName"),
      sortValue: (c) => `${c.firstName} ${c.lastName}`,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-100)] text-[var(--color-accent-700)]">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {c.firstName} {c.lastName}
            </p>
            {c.phone && <p className="text-xs text-[var(--text-muted)]">{c.phone}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "ccp",
      header: t("customers.ccp"),
      sortValue: (c) => c.ccp,
      render: (c) => (
        <div className="font-mono text-sm">
          <span className="text-[var(--text-primary)]">{c.ccp}</span>
          <span className="mx-1 text-[var(--text-muted)]">/</span>
          <span className="text-[var(--text-muted)]">{c.ccpKey}</span>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("payments.title")}
        description={t("payments.customer")}
        icon={<Wallet className="h-5 w-5" />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute inset-y-0 inline-start-0 my-auto h-4 w-4 ps-3 text-[var(--text-muted)]" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t("customers.search")}
            className="ps-10"
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<Search className="h-4 w-4" />}
          onClick={() => refetch()}
          isLoading={isFetching && !isLoading}
        >
          {t("common.refresh")}
        </Button>
      </div>

      <DataTable<Customer>
        columns={columns}
        rows={data?.items ?? []}
        rowKey={(c) => c.id}
        isLoading={isLoading}
        loadingRows={CUSTOMER_PAGE_SIZE}
        emptyTitle={t("payments.noPayments")}
        emptyDescription={searchInput ? t("common.noResults") : t("payments.customer")}
        emptyIcon={<Wallet className="h-8 w-8" />}
        onRowClick={onSelect}
        pagination={
          data
            ? {
                page,
                pageSize: CUSTOMER_PAGE_SIZE,
                total: data.total,
                totalPages: data.totalPages,
                onPageChange: setPage,
              }
            : undefined
        }
        rowActions={(c) => (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Wallet className="h-3.5 w-3.5" />}
            onClick={() => onSelect(c)}
          >
            {t("payments.history")}
          </Button>
        )}
      />
    </div>
  );
}

// ============================================================
// الطبقة 2 + 3: مساحة عمل الزبون — عقوده وأسطر أشهر الدفع
// ============================================================
function CustomerWorkspace({
  customer,
  onBack,
}: {
  customer: Customer;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const canCreate = useCan("payments.create");

  // البند المفتوح (الطبقة 3) — null = عرض العقود (الطبقة 2)
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  // حالة نافذة إنشاء الدفعة — مع التحميل المسبق (بند/قسط) عند الفتح من سطر
  const [modal, setModal] = useState<{
    open: boolean;
    itemId: number | null;
    installmentId: number | null;
  }>({ open: false, itemId: null, installmentId: null });

  // نظرة عقود الزبون — تخدم العقود والمودال وسجل الدفعات معًا.
  // الإبطال تلقائي بعد أي mutation (useIpcMutation يبطل الكاش كله)
  // فتعود الأسطر والتقارير للتحديث فورًا.
  const { data: overview, isLoading: overviewLoading } = useIpcQuery(
    "payments:getCustomerContracts",
    { customerId: customer.id },
    { cacheKey: `payments:getCustomerContracts:${customer.id}` }
  );

  // فلاتر مساعدة فوق النظرة — تُبنى مرة عند تغيّر البيانات
  const allItems = useMemo(
    () => overview?.contracts.flatMap((c) => c.items) ?? [],
    [overview]
  );
  const contractByItem = useMemo(() => {
    const m = new Map<number, ContractOverview>();
    for (const c of overview?.contracts ?? []) {
      for (const i of c.items) m.set(i.id, c);
    }
    return m;
  }, [overview]);
  // خرائط الربط لعمود «مرتبط بـ» في سجل الدفعات
  const linkMaps = useMemo(() => {
    const itemRef = new Map<number, string>();
    const installment = new Map<number, { ref: string; sortOrder: number }>();
    for (const item of allItems) {
      itemRef.set(item.id, item.reference);
      for (const inst of item.installments) {
        installment.set(inst.id, { ref: item.reference, sortOrder: inst.sortOrder });
      }
    }
    return { itemRef, installment };
  }, [allItems]);

  const selectedItem = allItems.find((i) => i.id === selectedItemId) ?? null;

  const openCreate = (itemId?: number, installmentId?: number) =>
    setModal({ open: true, itemId: itemId ?? null, installmentId: installmentId ?? null });
  const closeCreate = () =>
    setModal({ open: false, itemId: null, installmentId: null });

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("payments.title")}
        description={
          selectedItem
            ? `${selectedItem.reference} — ${selectedItem.productNameSnapshot}`
            : `${customer.firstName} ${customer.lastName}`
        }
        icon={<Wallet className="h-5 w-5" />}
        actions={
          <>
            {selectedItem && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<BackIcon className="h-4 w-4" />}
                onClick={() => setSelectedItemId(null)}
              >
                {t("payments.backToContracts")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<BackIcon className="h-4 w-4" />}
              onClick={onBack}
            >
              {t("common.back")}
            </Button>
            {canCreate && (
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => openCreate(selectedItem?.id)}
              >
                {t("payments.new")}
              </Button>
            )}
          </>
        }
      />

      {/* بطاقة معلومات الزبون */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-100)] text-[var(--color-accent-700)]">
              <User className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-[var(--text-primary)]">
                {customer.firstName} {customer.lastName}
              </p>
              <p className="font-mono text-sm text-[var(--text-muted)]">
                {t("customers.ccp")}: {customer.ccp} / {customer.ccpKey}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedItem ? (
        <InstallmentsSection
          item={selectedItem}
          canCreate={canCreate}
          onPay={(installmentId) => openCreate(selectedItem.id, installmentId)}
          onNew={() => openCreate(selectedItem.id)}
        />
      ) : (
        <ContractsOverviewSection
          overview={overview}
          isLoading={overviewLoading}
          canCreate={canCreate}
          contractByItem={contractByItem}
          onOpen={(item) => setSelectedItemId(item.id)}
          onPay={(item) => openCreate(item.id)}
        />
      )}

      {/* سجل الدفعات — يظهر في الطبقتين معًا */}
      <PaymentsHistory customer={customer} linkMaps={linkMaps} />

      {/* نافذة إنشاء دفعة — مع تخصيص */}
      {modal.open && (
        <CreatePaymentModal
          customer={customer}
          overview={overview}
          initialItemId={modal.itemId}
          initialInstallmentId={modal.installmentId}
          onClose={closeCreate}
        />
      )}
    </div>
  );
}

// ============================================================
// الطبقة 2: عقود الزبون — بنود مع المدفوع والمتبقي لكل بند
// جدول واحد مسطّح لكل بنود عقود الزبون (عمود العقد يميّز العقود) —
// المتبقي محسوب من الأقساط بنفس تعريف التقارير فلا تعارض مع ReportsPage.
// ============================================================
function ContractsOverviewSection({
  overview,
  isLoading,
  canCreate,
  contractByItem,
  onOpen,
  onPay,
}: {
  overview: CustomerContractsOverview | undefined;
  isLoading: boolean;
  canCreate: boolean;
  contractByItem: Map<number, ContractOverview>;
  onOpen: (item: ContractItemOverview) => void;
  onPay: (item: ContractItemOverview) => void;
}) {
  const { t } = useTranslation();

  const rows = useMemo(
    () => overview?.contracts.flatMap((c) => c.items) ?? [],
    [overview]
  );

  const totals = useMemo(() => {
    const due = rows.reduce((s, i) => s + i.dueAmount, 0);
    const paid = rows.reduce((s, i) => s + i.paidAmount, 0);
    return { due, paid, remaining: due - paid };
  }, [rows]);

  const columns: Column<ContractItemOverview>[] = [
    {
      key: "contract",
      header: t("payments.contractColumn"),
      sortValue: (i) => contractByItem.get(i.id)?.ref ?? "",
      render: (i) => {
        const contract = contractByItem.get(i.id);
        if (!contract) return "—";
        return (
          <div>
            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {contract.ref}
            </span>
            <p className="text-[11px] text-[var(--text-muted)]">{contract.year}</p>
          </div>
        );
      },
    },
    {
      key: "reference",
      header: t("contracts.reference"),
      sortValue: (i) => i.reference,
      render: (i) => (
        <span className="font-mono text-sm text-[var(--text-secondary)]">
          {i.reference}
        </span>
      ),
    },
    {
      key: "product",
      header: t("contracts.product"),
      sortValue: (i) => i.productNameSnapshot,
      render: (i) => (
        <span className="max-w-[220px] truncate font-medium text-[var(--text-primary)]">
          {i.productNameSnapshot}
        </span>
      ),
    },
    {
      key: "amount",
      header: t("contracts.amount"),
      sortValue: (i) => i.amount,
      align: "end",
      render: (i) => (
        <span className="text-[var(--text-secondary)]">{formatDzd(i.amount)}</span>
      ),
    },
    {
      key: "progress",
      header: t("payments.progressColumn"),
      sortValue: (i) => (i.totalCount > 0 ? i.paidCount / i.totalCount : 0),
      align: "center",
      render: (i) => {
        const pct =
          i.totalCount > 0 ? Math.round((i.paidCount / i.totalCount) * 100) : 0;
        return (
          <div className="mx-auto w-24">
            <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              {i.paidCount} / {i.totalCount}
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
              <div
                className="h-full rounded-full bg-[var(--color-success-600)]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: "paidAmount",
      header: t("payments.paidColumn"),
      sortValue: (i) => i.paidAmount,
      align: "end",
      render: (i) => (
        <span className="font-semibold text-[var(--color-success-600)]">
          {formatDzd(i.paidAmount)}
        </span>
      ),
    },
    {
      key: "remainingAmount",
      header: t("payments.remainingColumn"),
      sortValue: (i) => i.remainingAmount,
      align: "end",
      render: (i) => (
        <div>
          <div
            className={
              "font-bold tabular-nums " +
              (i.remainingAmount > 0
                ? "text-[var(--color-danger-600)]"
                : "text-[var(--color-success-600)]")
            }
          >
            {formatDzd(i.remainingAmount)}
          </div>
          {i.remainingCount > 0 && (
            <div className="text-[11px] text-[var(--text-muted)]">
              {i.remainingCount} {t("reports.installmentsCount")}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: t("common.status"),
      sortValue: (i) => (i.remainingCount === 0 && i.totalCount > 0 ? 1 : 0),
      align: "center",
      render: (i) => {
        if (i.totalCount > 0 && i.remainingCount === 0) {
          return (
            <span className="yc-badge yc-badge-green">
              {t("contracts.statusCompleted")}
            </span>
          );
        }
        // أسوأ حالة غير محصّلة — أقدم قسط غير محصّل (الأقساط مرتبة)
        const worst = i.installments.find((x) => UNPAID_STATUSES.includes(x.status));
        return worst ? <StatusBadge status={worst.status} /> : <span>—</span>;
      },
    },
  ];

  if (!isLoading && rows.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            title={t("payments.noContracts")}
            description={t("payments.noContractsHint")}
            icon={<FileText className="h-8 w-8" />}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <DataTable<ContractItemOverview>
      columns={columns}
      rows={rows}
      rowKey={(i) => i.id}
      isLoading={isLoading}
      loadingRows={6}
      emptyTitle={t("payments.noContracts")}
      emptyIcon={<FileText className="h-8 w-8" />}
      onRowClick={onOpen}
      toolbar={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            <span>
              {rows.length} {t("contracts.items")}
            </span>
          </span>
          <span>
            {t("payments.paidColumn")}:{" "}
            <b className="text-[var(--color-success-600)]">{formatDzd(totals.paid)}</b>
          </span>
          <span>
            {t("payments.remainingColumn")}:{" "}
            <b className="text-[var(--color-danger-600)]">
              {formatDzd(totals.remaining)}
            </b>
          </span>
        </div>
      }
      rowActions={(i) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ListChecks className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              onOpen(i);
            }}
          >
            {t("payments.openMonths")}
          </Button>
          {canCreate && i.remainingCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Banknote className="h-3.5 w-3.5" />}
              onClick={(e) => {
                e.stopPropagation();
                onPay(i);
              }}
            >
              {t("payments.pay")}
            </Button>
          )}
        </div>
      )}
    />
  );
}

// ============================================================
// الطبقة 3: أسطر أشهر الدفع للبند — حالة كل شهر قابلة للتعديل
// ============================================================
function InstallmentsSection({
  item,
  canCreate,
  onPay,
  onNew,
}: {
  item: ContractItemOverview;
  canCreate: boolean;
  onPay: (installmentId: number) => void;
  onNew: () => void;
}) {
  const { t } = useTranslation();

  // تعديل حالة القسط — نفس قناة صفحة الاقتطاعات (debits:updateStatus)
  const updateStatus = useIpcMutation("debits:updateStatus", {
    onSuccess: () => toast.success(t("payments.statusUpdated")),
    onError: (err) => toast.error(translateError(err, t)),
  });

  const pct =
    item.totalCount > 0 ? Math.round((item.paidCount / item.totalCount) * 100) : 0;

  const statusOptions: SelectOption[] = EDITABLE_STATUSES.map((s) => ({
    value: s,
    label: t(`debits.status.${s}` as never),
  }));

  const columns: Column<InstallmentOverview>[] = [
    {
      key: "sortOrder",
      header: t("contracts.installmentNo"),
      sortValue: (i) => i.sortOrder,
      render: (i) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            #{i.sortOrder}
          </span>
          {i.splitTotal != null && i.splitIndex != null && (
            <span className="yc-badge yc-badge-blue">
              {t("debits.partOf", { index: i.splitIndex, total: i.splitTotal })}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "month",
      header: t("payments.monthColumn"),
      sortValue: (i) => `${i.dueYear}-${String(i.dueMonth).padStart(2, "0")}`,
      render: (i) => (
        <span className="text-[var(--text-secondary)]">
          {monthLabel(i.dueMonth)} {i.dueYear}
        </span>
      ),
    },
    {
      key: "dueDate",
      header: t("contracts.dueDate"),
      sortValue: (i) => i.dueDate,
      render: (i) => (
        <span className="font-mono text-sm text-[var(--text-muted)]">
          {formatDate(i.dueDate)}
        </span>
      ),
    },
    {
      key: "reference",
      header: t("contracts.reference"),
      sortValue: (i) => i.reference,
      render: (i) => (
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {i.reference}
        </span>
      ),
    },
    {
      key: "amount",
      header: t("payments.amount"),
      sortValue: (i) => i.amount,
      align: "end",
      render: (i) => (
        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
          {formatDzd(i.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("common.status"),
      sortValue: (i) => i.status,
      align: "center",
      render: (i) => <StatusBadge status={i.status} />,
    },
    {
      key: "editStatus",
      header: t("payments.statusEditColumn"),
      align: "center",
      render: (i) => (
        <Select
          options={statusOptions}
          value={i.status}
          aria-label={t("debits.updateStatus")}
          disabled={updateStatus.isLoading}
          className="w-36"
          onChange={(e) =>
            updateStatus.mutate({
              installmentId: i.id,
              // خيارات العمود من EDITABLE_STATUSES حصرًا — "split" غير وارد
              status: e.target.value as Exclude<InstallmentStatus, "split">,
            })
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* ملخص البند + شريط التقدم */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Receipt className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span className="font-mono font-bold text-[var(--text-primary)]">
                  {item.reference}
                </span>
                <span className="text-[var(--text-secondary)]">
                  — {item.productNameSnapshot}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t("contracts.ddebut")}: {formatDate(item.ddebut)} ·{" "}
                {t("contracts.dfin")}: {formatDate(item.dfin)} ·{" "}
                {t("debits.jourPrel")}: J{item.jourPrel}
              </p>
            </div>
            {canCreate && (
              <Button
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={onNew}
              >
                {t("payments.newOnItem")}
              </Button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat
              label={t("contracts.amount")}
              value={formatDzd(item.amount)}
              tone="muted"
            />
            <MiniStat
              label={t("payments.paidColumn")}
              value={formatDzd(item.paidAmount)}
              hint={`${item.paidCount} / ${item.totalCount}`}
              tone="success"
            />
            <MiniStat
              label={t("payments.remainingColumn")}
              value={formatDzd(item.remainingAmount)}
              hint={
                item.remainingCount > 0
                  ? `${item.remainingCount} ${t("reports.installmentsCount")}`
                  : undefined
              }
              tone={item.remainingAmount > 0 ? "danger" : "success"}
            />
            <div>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {t("reports.collectionRate")}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-hover)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-success-600)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {pct}%
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <DataTable<InstallmentOverview>
        columns={columns}
        rows={item.installments}
        rowKey={(i) => i.id}
        emptyTitle={t("contracts.noInstallments")}
        emptyIcon={<ListChecks className="h-8 w-8" />}
        toolbar={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <ListChecks className="h-4 w-4" />
              <span>
                {item.installments.length} {t("reports.installmentsCount")}
              </span>
            </span>
            <span>
              {t("payments.paidColumn")}:{" "}
              <b className="text-[var(--color-success-600)]">
                {formatDzd(item.paidAmount)}
              </b>
            </span>
            <span>
              {t("payments.remainingColumn")}:{" "}
              <b className="text-[var(--color-danger-600)]">
                {formatDzd(item.remainingAmount)}
              </b>
            </span>
          </div>
        }
        rowActions={(i) =>
          UNPAID_STATUSES.includes(i.status) ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Banknote className="h-3.5 w-3.5" />}
              disabled={!canCreate}
              onClick={() => onPay(i.id)}
            >
              {t("payments.pay")}
            </Button>
          ) : (
            <span className="flex items-center gap-1 text-xs text-[var(--color-success-600)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t("reports.collected")}
            </span>
          )
        }
      />

      <TableHint text={t("payments.monthsHint")} />
    </div>
  );
}

// ============================================================
// سجل دفعات الزبون — مع عمود «مرتبط بـ» (مرجع البند/القسط)
// ============================================================
function PaymentsHistory({
  customer,
  linkMaps,
}: {
  customer: Customer;
  linkMaps: {
    itemRef: Map<number, string>;
    installment: Map<number, { ref: string; sortOrder: number }>;
  };
}) {
  const { t } = useTranslation();

  const { data: payments, isLoading } = useIpcQuery(
    "payments:getByCustomer",
    { customerId: customer.id },
    { cacheKey: `payments:getByCustomer:${customer.id}` }
  );

  const totalAmount = useMemo(
    () => (payments ?? []).reduce((s, p) => s + p.amount, 0),
    [payments]
  );

  const columns: Column<Payment>[] = [
    {
      key: "receiptNumber",
      header: t("payments.receiptNumber"),
      sortValue: (p) => p.receiptNumber,
      render: (p) => (
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {p.receiptNumber}
          </span>
        </div>
      ),
    },
    {
      key: "paymentDate",
      header: t("payments.date"),
      sortValue: (p) => p.paymentDate,
      render: (p) => (
        <span className="font-mono text-sm text-[var(--text-secondary)]">
          {formatDate(p.paymentDate)}
        </span>
      ),
    },
    {
      key: "amount",
      header: t("payments.amount"),
      sortValue: (p) => p.amount,
      align: "end",
      render: (p) => (
        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
          {formatDzd(p.amount)}
        </span>
      ),
    },
    {
      key: "paymentMethod",
      header: t("payments.method"),
      sortValue: (p) => p.paymentMethod,
      align: "center",
      render: (p) => <MethodBadge method={p.paymentMethod} />,
    },
    {
      key: "linked",
      header: t("payments.linkedToColumn"),
      render: (p) => {
        if (p.installmentId != null) {
          const m = linkMaps.installment.get(p.installmentId);
          return m ? (
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {m.ref} · #{m.sortOrder}
            </span>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">—</span>
          );
        }
        if (p.contractItemId != null) {
          const ref = linkMaps.itemRef.get(p.contractItemId);
          return ref ? (
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {ref}
            </span>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">—</span>
          );
        }
        return (
          <span className="text-xs text-[var(--text-muted)]">
            {t("payments.unlinkedPayment")}
          </span>
        );
      },
    },
    {
      key: "notes",
      header: t("payments.notes"),
      render: (p) =>
        p.notes ? (
          <span className="text-sm text-[var(--text-secondary)]">{p.notes}</span>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">—</span>
        ),
    },
  ];

  return (
    <DataTable<Payment>
      columns={columns}
      rows={payments ?? []}
      rowKey={(p) => p.id}
      isLoading={isLoading}
      loadingRows={5}
      emptyTitle={t("payments.noPayments")}
      emptyIcon={<Wallet className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <Banknote className="h-4 w-4" />
            <span>
              {(payments ?? []).length} {t("payments.title")}
            </span>
          </div>
          {totalAmount > 0 && (
            <div className="text-sm">
              <span className="text-[var(--text-muted)]">{t("payments.total")}: </span>
              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                {formatDzd(totalAmount)}
              </span>
            </div>
          )}
        </div>
      }
    />
  );
}

// ============================================================
// نافذة إنشاء دفعة — تخصيص لقسط بعينه (معتمد) أو دفع عام (استثناء)
// ============================================================
function CreatePaymentModal({
  customer,
  overview,
  initialItemId,
  initialInstallmentId,
  onClose,
}: {
  customer: Customer;
  overview: CustomerContractsOverview | undefined;
  initialItemId: number | null;
  initialInstallmentId: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  // البنود القابلة للتخصيص: لديها قسط غير محصّل على الأقل
  const allItems = useMemo(
    () => overview?.contracts.flatMap((c) => c.items) ?? [],
    [overview]
  );
  const payableItems = useMemo(
    () =>
      allItems.filter((i) =>
        i.installments.some((x) => UNPAID_STATUSES.includes(x.status))
      ),
    [allItems]
  );

  const [general, setGeneral] = useState(false);
  const [itemId, setItemId] = useState<number | null>(
    initialItemId ?? payableItems[0]?.id ?? null
  );

  const selectedItem = allItems.find((i) => i.id === itemId) ?? null;
  const unpaidInstallments = useMemo(
    () =>
      selectedItem?.installments.filter((x) =>
        UNPAID_STATUSES.includes(x.status)
      ) ?? [],
    [selectedItem]
  );

  const [installmentId, setInstallmentId] = useState<number | null>(
    initialInstallmentId ?? unpaidInstallments[0]?.id ?? null
  );
  const selectedInstallment =
    unpaidInstallments.find((i) => i.id === installmentId) ?? null;

  // المبلغ — يُملأ تلقائيًا بمبلغ القسط المختار (والتخصيص يشترط تطابقه)
  const [amount, setAmount] = useState<string>(() =>
    selectedInstallment ? String(selectedInstallment.amount) : ""
  );
  useEffect(() => {
    if (selectedInstallment) setAmount(String(selectedInstallment.amount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installmentId, itemId]);

  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);

  const amountNum = Number(amount);
  const amountValid = amountNum > 0;
  const matchesInstallment =
    !selectedInstallment || sameAmount(amountNum, selectedInstallment.amount);

  const createMutation = useIpcMutation("payments:create", {
    onSuccess: () => {
      // الإبطال التلقائي يحدّث العقود والسجل والتقارير المفتوحة معًا.
      // العلم من ref لا من الحالة — الإبطال قد يعيد رسم المودال قبل
      // وصول onSuccess فيصبح selectedInstallment null (صار manual_paid)
      toast.success(
        allocatedRef.current ? t("payments.createdAllocated") : t("payments.created")
      );
      onClose();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });
  // هل الدفعة المرسلة كانت مخصصة لقسط؟ — يُضبط لحظة الإرسال
  const allocatedRef = useRef(false);

  const itemOptions: SelectOption[] = payableItems.map((i) => ({
    value: i.id,
    label: `${i.reference} — ${i.productNameSnapshot}`,
  }));

  const installmentOptions: SelectOption[] = unpaidInstallments.map((i) => ({
    value: i.id,
    label: `#${i.sortOrder} — ${monthLabel(i.dueMonth)} ${i.dueYear} (${formatDzd(
      i.amount
    )})`,
  }));

  const methodOptions: SelectOption[] = PAYMENT_METHODS.map((m) => ({
    value: m,
    label: t(`payments.methods.${m}` as never),
  }));

  const canSubmit =
    !createMutation.isLoading &&
    amountValid &&
    (general || (selectedItem != null && selectedInstallment != null && matchesInstallment));

  const handleSubmit = () => {
    setTouched(true);
    if (!canSubmit) return;
    allocatedRef.current = !general && !!selectedInstallment;
    createMutation.mutateAsync({
      customerId: customer.id,
      contractItemId: !general && selectedItem ? selectedItem.id : undefined,
      installmentId: !general && selectedInstallment ? selectedInstallment.id : undefined,
      amount: amountNum,
      paymentMethod: method,
      paymentDate,
      notes: notes.trim() ? notes.trim() : undefined,
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t("payments.new")}
      description={`${customer.firstName} ${customer.lastName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="payment-form"
            isLoading={createMutation.isLoading}
            disabled={!canSubmit}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="payment-form"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="space-y-4"
      >
        {/* التخصيص — البند ثم القسط */}
        {!general && (
          <div className="space-y-3 rounded-lg border border-[var(--border-light)] p-3">
            <div>
              <Label required>{t("payments.selectItem")}</Label>
              {payableItems.length === 0 ? (
                <p className="mt-1 flex items-center gap-2 rounded-lg bg-[var(--bg-hover)] p-2 text-xs text-[var(--text-muted)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success-600)]" />
                  {t("payments.allCollected")}
                </p>
              ) : (
                <Select
                  options={itemOptions}
                  value={itemId ?? ""}
                  placeholder={t("payments.selectItem")}
                  hasError={touched && selectedItem == null}
                  onChange={(e) => {
                    setItemId(Number(e.target.value));
                    setInstallmentId(null);
                  }}
                />
              )}
            </div>

            {selectedItem && (
              <div>
                <Label required>{t("payments.selectInstallment")}</Label>
                {unpaidInstallments.length === 0 ? (
                  <p className="mt-1 flex items-center gap-2 rounded-lg bg-[var(--bg-hover)] p-2 text-xs text-[var(--text-muted)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success-600)]" />
                    {t("payments.allCollected")}
                  </p>
                ) : (
                  <Select
                    options={installmentOptions}
                    value={installmentId ?? ""}
                    placeholder={t("payments.selectInstallment")}
                    hasError={touched && selectedInstallment == null}
                    onChange={(e) => setInstallmentId(Number(e.target.value))}
                  />
                )}
                {selectedInstallment && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {t("payments.allocationHint", {
                      amount: formatDzd(selectedInstallment.amount),
                    })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* الدفع العام — استثناء صريح */}
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={general}
            onChange={(e) => setGeneral(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span className="text-sm text-[var(--text-secondary)]">
            {t("payments.generalOption")}
          </span>
        </label>
        {general && (
          <p className="flex items-start gap-1.5 rounded-lg bg-[var(--color-warning-100)] p-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning-600)]" />
            {t("payments.generalWarning")}
          </p>
        )}

        {/* المبلغ */}
        <div>
          <Label required>{t("payments.amount")}</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            hasError={touched && (!amountValid || (selectedInstallment != null && !matchesInstallment))}
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <FieldError
            error={
              touched && !amountValid
                ? t("validation.positive")
                : touched &&
                    selectedInstallment != null &&
                    !matchesInstallment
                  ? t("payments.amountMustMatch")
                  : null
            }
          />
          {selectedInstallment && (
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("payments.installmentAmountLabel")}:{" "}
              <b className="tabular-nums">
                {formatDzd(selectedInstallment.amount)}
              </b>
            </p>
          )}
        </div>

        {/* طريقة الدفع + التاريخ */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label required>{t("payments.method")}</Label>
            <Select
              options={methodOptions}
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            />
          </div>
          <div>
            <Label required>{t("payments.date")}</Label>
            <input
              type="date"
              className="yc-input"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>
        </div>

        {/* ملاحظات */}
        <div>
          <Label>{t("payments.notes")}</Label>
          <Textarea
            rows={2}
            maxLength={500}
            placeholder={t("payments.notes")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {/* تنبيه: رقم الإيصال يُولّد تلقائيًا */}
        <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-hover)] p-3 text-xs text-[var(--text-muted)]">
          <Receipt className="h-4 w-4 shrink-0" />
          <span>{t("payments.receiptNumber")}: REC-YYYY-NNNN (تلقائي)</span>
        </div>
      </form>
    </Modal>
  );
}

// ============================================================
// مكونات مساعدة
// ============================================================

// إحصائية مصغّرة في ملخص البند
function MiniStat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone: "muted" | "success" | "danger";
}) {
  const toneClass =
    tone === "success"
      ? "text-[var(--color-success-600)]"
      : tone === "danger"
        ? "text-[var(--color-danger-600)]"
        : "text-[var(--text-primary)]";
  return (
    <div>
      <p className="truncate text-xs text-[var(--text-muted)]">{label}</p>
      <p className={"text-base font-bold tabular-nums " + toneClass}>{value}</p>
      {hint && <p className="truncate text-[11px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

// شارة حالة القسط — نفس ميتاداتا صفحة الاقتطاعات (debits.status.*)
function StatusBadge({ status }: { status: InstallmentStatus }) {
  const { t } = useTranslation();
  const meta = getInstallmentStatusMeta(status);
  return (
    <span className={"yc-badge " + meta.badgeClass}>{t(meta.i18nKey as never)}</span>
  );
}

function MethodBadge({ method }: { method: PaymentMethod }) {
  const { t } = useTranslation();
  const colorMap: Record<PaymentMethod, "green" | "blue" | "amber" | "coral"> = {
    cash: "green",
    check: "blue",
    transfer: "amber",
    other: "coral",
  };
  return <Badge color={colorMap[method]}>{t(`payments.methods.${method}` as never)}</Badge>;
}

// شرح مبسط تحت جدول الأسطر
function TableHint({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  );
}

// تسمية الشهر — أسماء جزائرية بالعربية / فرنسية (نفس قوائم ReportsPage).
// تُقرأ اللغة من نسخة i18n مباشرة بلا hooks — تُستدعى داخل render callbacks
// للأعمدة فلا يجوز استدعاء useTranslation فيها.
function monthLabel(month: number): string {
  const isFr = i18n.language?.startsWith("fr");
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

function translateError(
  err: string | Error,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : err;
  if (!msg) return t("errors.unknown");
  if (
    msg.startsWith("validation.") ||
    msg.startsWith("payments.") ||
    msg.startsWith("customers.") ||
    msg.startsWith("debits.")
  ) {
    return t(msg as never) ?? msg;
  }
  return msg;
}
