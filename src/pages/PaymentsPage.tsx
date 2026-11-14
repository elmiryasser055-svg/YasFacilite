// frontend/src/pages/PaymentsPage.tsx
// YasFacilite — صفحة الدفعات النقدية (F5).
// لا يوجد payments:list عام في الـ backend — نمط F3: اختيار زبون → سجل دفعاته.
//
// قنوات IPC:
//   - customers:search        → اختيار الزبون
//   - payments:getByCustomer   → سجل دفعات الزبون
//   - payments:create          → إنشاء دفعة (يولّد رقم إيصال تلقائيًا)
//
// الصلاحيات: payments.create (زر دفعة جديدة)، payments.view (الرؤية).

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
  useDebounce,
  useCan,
} from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import { todayIso } from "../lib/date";
import type { Customer, Payment, PaymentMethod } from "../types";

// ============================================================
// Constants
// ============================================================
const CUSTOMER_PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
const PAYMENT_METHODS: PaymentMethod[] = ["cash", "check", "transfer", "other"];

// ============================================================
// نموذج إنشاء دفعة — مطابق لـ createPaymentSchema
// ============================================================
const paymentSchema = z.object({
  customerId: z.number().int().positive(),
  amount: z.number().positive("validation.positive"),
  paymentMethod: z.enum(["cash", "check", "transfer", "other"]),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date"),
  notes: z.string().max(500).optional().or(z.literal("")),
});
type PaymentFormValues = z.infer<typeof paymentSchema>;

// ============================================================
// Page
// ============================================================
export function PaymentsPage() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  const canCreate = useCan("payments.create");

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // ============================================================
  // الطبقة 1: بحث الزبائن
  // ============================================================
  if (!selectedCustomer) {
    return (
      <CustomerPicker
        onSelect={(c) => setSelectedCustomer(c)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("payments.title")}
        description={`${selectedCustomer.firstName} ${selectedCustomer.lastName}`}
        icon={<Wallet className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<BackIcon className="h-4 w-4" />}
              onClick={() => setSelectedCustomer(null)}
            >
              {t("common.back")}
            </Button>
            {canCreate && (
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setShowCreateModal(true)}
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
                {selectedCustomer.firstName} {selectedCustomer.lastName}
              </p>
              <p className="font-mono text-sm text-[var(--text-muted)]">
                {t("customers.ccp")}: {selectedCustomer.ccp} / {selectedCustomer.ccpKey}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* سجل الدفعات */}
      <PaymentsHistory customer={selectedCustomer} />

      {/* نافذة إنشاء دفعة */}
      {showCreateModal && (
        <CreatePaymentModal
          customer={selectedCustomer}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            invalidateIpcQueryPrefix(`payments:getByCustomer:${selectedCustomer.id}`);
          }}
        />
      )}
    </div>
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
// سجل دفعات الزبون
// ============================================================
function PaymentsHistory({ customer }: { customer: Customer }) {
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
        <span className="font-semibold text-[var(--text-primary)]">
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
              <span className="font-bold text-[var(--text-primary)]">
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
// نافذة إنشاء دفعة
// ============================================================
function CreatePaymentModal({
  customer,
  onClose,
  onSuccess,
}: {
  customer: Customer;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();

  const createMutation = useIpcMutation("payments:create", {
    onSuccess: () => {
      toast.success(t("payments.created"));
      onSuccess();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      customerId: customer.id,
      amount: 0,
      paymentMethod: "cash",
      paymentDate: todayIso(),
      notes: "",
    },
  });

  const methodOptions: SelectOption[] = PAYMENT_METHODS.map((m) => ({
    value: m,
    label: t(`payments.methods.${m}` as never),
  }));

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
            disabled={createMutation.isLoading}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="payment-form"
        onSubmit={handleSubmit((values) =>
          createMutation.mutateAsync({
            ...values,
            notes: values.notes ? values.notes : undefined,
          })
        )}
        className="space-y-4"
      >
        {/* المبلغ */}
        <div>
          <Label required>{t("payments.amount")}</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            hasError={!!errors.amount}
            placeholder="0.00"
            {...register("amount", { valueAsNumber: true })}
          />
          <FieldError
            error={errors.amount ? t("validation.positive") : null}
          />
        </div>

        {/* طريقة الدفع + التاريخ */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label required>{t("payments.method")}</Label>
            <Select
              options={methodOptions}
              hasError={!!errors.paymentMethod}
              {...register("paymentMethod")}
            />
          </div>
          <div>
            <Label required>{t("payments.date")}</Label>
            <input type="date" className="yc-input" {...register("paymentDate")} />
            <FieldError error={errors.paymentDate ? t("validation.date") : null} />
          </div>
        </div>

        {/* ملاحظات */}
        <div>
          <Label>{t("payments.notes")}</Label>
          <Textarea
            rows={2}
            maxLength={500}
            placeholder={t("payments.notes")}
            hasError={!!errors.notes}
            {...register("notes")}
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
// Helpers
// ============================================================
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

function translateError(
  err: string | Error,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : err;
  if (!msg) return t("errors.unknown");
  if (msg.startsWith("validation.") || msg.startsWith("payments.") || msg.startsWith("customers.")) {
    return t(msg as never) ?? msg;
  }
  return msg;
}
