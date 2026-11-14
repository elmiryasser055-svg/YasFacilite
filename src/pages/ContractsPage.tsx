// frontend/src/pages/ContractsPage.tsx
// YasFacilite — صفحة العقود (F3).
// تدفّق: اختيار زبون → عرض عقوده → عرض بنود عقد → إضافة بند (مع معاينة الأقساط) → حذف بند.
//
// ملاحظة معمارية: لا يوجد "إنشاء عقد" مستقل في الـ backend.
// العقد الأب يُنشأ ضمنيًا عند إضافة أول بند لزبون في سنة معيّنة.
// الوحدة التي يتعامل معها المستخدم هي البند (ContractItem).
//
// قنوات IPC:
//   - customers:search        → اختيار الزبون
//   - contracts:getByCustomer  → عقود زبون (مُجمّعة حسب السنة)
//   - contractItems:getByContract → بنود عقد
//   - contracts:createItem     → إضافة بند (يُنشئ العقد تلقائيًا + كل الأقساط)
//   - contractItems:delete     → حذف بند مع أقساطه
//
// الصلاحيات: contracts.create / contracts.delete (الرؤية لكل الأدوار)

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import {
  FileText,
  Plus,
  Trash2,
  Search,
  ArrowRight,
  ArrowLeft,
  User,
  Package,
  CalendarClock,
  Receipt,
  ChevronLeft,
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
  ConfirmDialog,
  Badge,
  Card,
  CardHeader,
  CardContent,
  EmptyState,
  type Column,
} from "../components/ui";
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
  useDebounce,
  useCan,
} from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import { ipcErrorMessage } from "../lib/translateError";
import {
  fromIso,
  toDisplay,
  todayIso,
  computeDFin,
  generateDueDates,
  getMonthYear,
} from "../lib/date";
import type {
  Customer,
  Contract,
  ContractItem,
  Product,
  Installment,
  JourPrel,
} from "../types";

// ============================================================
// Constants
// ============================================================
const CUSTOMER_PAGE_SIZE = 10;
const CUSTOMER_SEARCH_PREFIX = "contracts:cust-search";
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// نموذج إنشاء بند — مطابق لـ createContractItemSchema في الـ backend
// ============================================================
const contractItemSchema = z.object({
  customerId: z.number().int().positive("contracts.customer"),
  productId: z.number().int().positive("contracts.product"),
  sellingPrice: z.number().positive("validation.positive"),
  amount: z.number().positive("validation.positive"),
  nbrEcheance: z
    .number()
    .int()
    .min(1, "validation.positive")
    .max(120, "validation.tooLong"),
  jourPrel: z.union([z.literal(10), z.literal(30)]),
  ddebut: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date"),
  notes: z.string().max(500).optional().or(z.literal("")),
});
type ContractItemFormValues = z.infer<typeof contractItemSchema>;

// ============================================================
// Page — master-detail
// ============================================================
export function ContractsPage() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  // صلاحيات
  const canCreate = useCan("contracts.create");
  const canDelete = useCan("contracts.delete");

  // الحالة المحلية — اختيار الزبون + العقد النشط
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);

  // نافذة الإنشاء
  const [showCreateModal, setShowCreateModal] = useState(false);
  // تأكيد الحذف
  const [deleteTarget, setDeleteTarget] = useState<ContractItem | null>(null);

  // delete mutation — على مستوى أعلى المكون (قواعد الـ hooks)
  const deleteMutation = useIpcMutation("contractItems:delete", {
    onSuccess: () => {
      toast.success(t("contracts.deleted"));
      invalidateIpcQueryPrefix(`contractItems:getByContract:${selectedContract?.id}`);
      invalidateIpcQueryPrefix(`contracts:getByCustomer:${selectedCustomer?.id}`);
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // ============================================================
  // الطبقة 1: بحث الزبائن (يظهر فقط قبل اختيار زبون)
  // ============================================================
  if (!selectedCustomer) {
    return (
      <CustomerPicker
        onSelect={(c) => {
          setSelectedCustomer(c);
          setSelectedContract(null);
        }}
      />
    );
  }

  // ============================================================
  // الطبقة 2 + 3: عقود الزبون المختار + بنود العقد النشط
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("contracts.title")}
        description={`${selectedCustomer.firstName} ${selectedCustomer.lastName}`}
        icon={<FileText className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<BackIcon className="h-4 w-4" />}
              onClick={() => {
                setSelectedCustomer(null);
                setSelectedContract(null);
              }}
            >
              {t("common.back")}
            </Button>
            {canCreate && (
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setShowCreateModal(true)}
              >
                {t("contracts.new")}
              </Button>
            )}
          </>
        }
      />

      {/* بطاقة معلومات الزبون */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-700)]">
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

      {/* Master-Detail: عقود الزبون + بنود العقد المختار */}
      <ContractsMasterDetail
        customer={selectedCustomer}
        selectedContract={selectedContract}
        onSelectContract={setSelectedContract}
        canDelete={canDelete}
        onDeleteItem={setDeleteTarget}
      />

      {/* نافذة إضافة بند */}
      {showCreateModal && (
        <CreateContractItemModal
          customer={selectedCustomer}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            // إعادة جلب عقود الزبون + البنود
            invalidateIpcQueryPrefix(`contracts:getByCustomer:${selectedCustomer.id}`);
            if (selectedContract) {
              invalidateIpcQueryPrefix(
                `contractItems:getByContract:${selectedContract.id}`
              );
            }
          }}
        />
      )}

      {/* تأكيد حذف بند */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={t("contracts.deleteItemConfirm")}
        description={deleteTarget ? `${deleteTarget.reference} — ${deleteTarget.productNameSnapshot}` : undefined}
        confirmLabel={t("common.delete")}
        variant="danger"
        isLoading={deleteMutation.isLoading}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync({ id: deleteTarget.id });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// الطبقة 1: بحث الزبائن واختيار أحدهم
// ============================================================
function CustomerPicker({
  onSelect,
}: {
  onSelect: (c: Customer) => void;
}) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "customers:search",
    { query: debouncedQuery, page, pageSize: CUSTOMER_PAGE_SIZE },
    { cacheKey: `${CUSTOMER_SEARCH_PREFIX}:${debouncedQuery}:${page}` }
  );

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: t("customers.fullName"),
      sortValue: (c) => `${c.firstName} ${c.lastName}`,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-700)]">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {c.firstName} {c.lastName}
            </p>
            {c.phone && (
              <p className="text-xs text-[var(--text-muted)]">{c.phone}</p>
            )}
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
        title={t("contracts.title")}
        description={t("contracts.customer")}
        icon={<FileText className="h-5 w-5" />}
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
        emptyTitle={t("customers.noCustomers")}
        emptyDescription={searchInput ? t("common.noResults") : t("customers.noCustomers")}
        emptyIcon={<User className="h-8 w-8" />}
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
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={() => onSelect(c)}
          >
            {t("contracts.title")}
          </Button>
        )}
      />

      {error && (
        <p className="text-sm text-[var(--color-danger-600)]">
          {ipcErrorMessage(error, t)}
        </p>
      )}
    </div>
  );
}

// ============================================================
// الطبقة 2 + 3: قائمة العقود (يسار) + بنود العقد المختار (يمين)
// ============================================================
function ContractsMasterDetail({
  customer,
  selectedContract,
  onSelectContract,
  canDelete,
  onDeleteItem,
}: {
  customer: Customer;
  selectedContract: Contract | null;
  onSelectContract: (c: Contract | null) => void;
  canDelete: boolean;
  onDeleteItem: (item: ContractItem) => void;
}) {
  const { t } = useTranslation();

  // جلب كل عقود الزبون
  const {
    data: contracts,
    isLoading: contractsLoading,
    refetch: refetchContracts,
  } = useIpcQuery(
    "contracts:getByCustomer",
    { customerId: customer.id },
    { cacheKey: `contracts:getByCustomer:${customer.id}` }
  );

  // جلب بنود العقد المختار
  const {
    data: items,
    isLoading: itemsLoading,
  } = useIpcQuery(
    "contractItems:getByContract",
    { id: selectedContract?.id ?? 0 },
    {
      cacheKey: selectedContract
        ? `contractItems:getByContract:${selectedContract.id}`
        : "contractItems:none",
      enabled: !!selectedContract,
    }
  );

  // عند تحميل العقود، اختر الأول تلقائيًا إن لم يوجد اختيار
  useEffect(() => {
    if (contracts && contracts.length > 0 && !selectedContract) {
      onSelectContract(contracts[0]);
    }
  }, [contracts, selectedContract, onSelectContract]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* العمود الأيسر: قائمة العقود */}
      <div className="lg:col-span-1">
        <Card className="!p-0">
          <CardHeader
            title={t("contracts.title")}
            description={`${contracts?.length ?? 0} ${t("common.total")}`}
            className="px-4 pt-4"
          />
          <div className="max-h-[500px] overflow-y-auto p-2">
            {contractsLoading ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse-soft rounded-xl bg-[var(--bg-hover)]"
                  />
                ))}
              </div>
            ) : !contracts || contracts.length === 0 ? (
              <EmptyState
                title={t("contracts.noContracts")}
                icon={<FileText className="h-8 w-8" />}
              />
            ) : (
              <div className="space-y-1.5">
                {contracts.map((c) => {
                  const isActive = selectedContract?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectContract(c)}
                      className={
                        "flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-start transition-all " +
                        (isActive
                          ? "border-[var(--color-primary-500)] bg-[var(--color-primary-100)]"
                          : "border-transparent hover:bg-[var(--bg-hover)]")
                      }
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                          {c.year}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t("contracts.suffix")}: {String(c.sequence).padStart(4, "0")}
                        </p>
                      </div>
                      <ContractStatusBadge status={c.status} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* العمود الأيمن: بنود العقد المختار */}
      <div className="lg:col-span-2">
        {!selectedContract ? (
          <Card>
            <CardContent>
              <EmptyState
                title={t("contracts.noContracts")}
                description={t("contracts.customer")}
                icon={<ChevronLeft className="h-8 w-8 rotate-180" />}
              />
            </CardContent>
          </Card>
        ) : (
          <ContractItemsTable
            contract={selectedContract}
            items={items ?? []}
            isLoading={itemsLoading}
            canDelete={canDelete}
            onDeleteItem={onDeleteItem}
            onRefresh={refetchContracts}
          />
        )}
      </div>
    </div>
  );
}

// ============================================================
// جدول بنود العقد
// ============================================================
function ContractItemsTable({
  contract,
  items,
  isLoading,
  canDelete,
  onDeleteItem,
  onRefresh,
}: {
  contract: Contract;
  items: ContractItem[];
  isLoading: boolean;
  canDelete: boolean;
  onDeleteItem: (item: ContractItem) => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();

  const columns: Column<ContractItem>[] = [
    {
      key: "reference",
      header: t("contracts.reference"),
      sortValue: (i) => i.reference,
      render: (i) => (
        <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
          {i.reference}
        </div>
      ),
    },
    {
      key: "product",
      header: t("contracts.product"),
      sortValue: (i) => i.productNameSnapshot,
      render: (i) => (
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <span className="truncate text-sm text-[var(--text-primary)]">
            {i.productNameSnapshot}
          </span>
        </div>
      ),
    },
    {
      key: "sellingPrice",
      header: t("contracts.sellingPrice"),
      sortValue: (i) => i.sellingPrice,
      align: "end",
      render: (i) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(i.sellingPrice)}
        </span>
      ),
    },
    {
      key: "amount",
      header: t("contracts.amount"),
      sortValue: (i) => i.amount,
      align: "end",
      render: (i) => (
        <span className="text-sm text-[var(--text-secondary)]">
          {formatDzd(i.amount)} × {i.nbrEcheance}
        </span>
      ),
    },
    {
      key: "jourPrel",
      header: t("contracts.jourPrel"),
      sortValue: (i) => i.jourPrel,
      align: "center",
      render: (i) => (
        <Badge color={i.jourPrel === 10 ? "blue" : "coral"}>
          {i.jourPrel === 10 ? t("debits.jourPrel10") : t("debits.jourPrel30")}
        </Badge>
      ),
    },
    {
      key: "ddfin",
      header: t("contracts.ddebut") + " → " + t("contracts.dfin"),
      render: (i) => (
        <div className="text-xs text-[var(--text-muted)]">
          <div>{formatDate(i.ddebut)}</div>
          <div className="font-mono">{i.dfin}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: t("contracts.status"),
      sortValue: (i) => i.status,
      render: (i) => <ContractStatusBadge status={i.status} />,
    },
  ];

  return (
    <DataTable<ContractItem>
      columns={columns}
      rows={items}
      rowKey={(i) => i.id}
      isLoading={isLoading}
      loadingRows={4}
      emptyTitle={t("contracts.noContracts")}
      emptyIcon={<FileText className="h-8 w-8" />}
      toolbar={
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Receipt className="h-4 w-4" />
          <span className="font-mono">{contract.year}</span>
          <span>·</span>
          <span>
            {items.length} {t("contracts.items")}
          </span>
        </div>
      }
      rowActions={
        canDelete
          ? (item) => (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => onDeleteItem(item)}
              >
                {t("common.delete")}
              </Button>
            )
          : undefined
      }
    />
  );
}

// ============================================================
// نافذة إضافة بند — مع معاينة حيّة لجدول الأقساط
// ============================================================
function CreateContractItemModal({
  customer,
  onClose,
  onSuccess,
}: {
  customer: Customer;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const canViewCost = useCan("reports.costView");

  // بحث المنتجات داخل النافذة
  const [productSearch, setProductSearch] = useState("");
  const { debounced: debouncedProductQuery } = useDebounce(productSearch, SEARCH_DEBOUNCE_MS);
  const { data: productsData, isLoading: productsLoading } = useIpcQuery(
    "products:search",
    { query: debouncedProductQuery, page: 1, pageSize: 50 },
    { cacheKey: `contracts:prod-search:${debouncedProductQuery}` }
  );

  const createMutation = useIpcMutation("contracts:createItem", {
    onSuccess: () => {
      toast.success(t("contracts.created"));
      onSuccess();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ContractItemFormValues>({
    resolver: zodResolver(contractItemSchema),
    defaultValues: {
      customerId: customer.id,
      productId: 0,
      sellingPrice: 0,
      amount: 0,
      nbrEcheance: 1,
      jourPrel: 10,
      ddebut: todayIso(),
      notes: "",
    },
  });

  // مراقبة القيم للمعاينة الحيّة
  const watchedValues = watch();
  const productId = Number(watchedValues.productId);
  const sellingPrice = Number(watchedValues.sellingPrice);
  const amount = Number(watchedValues.amount);
  const nbrEcheance = Number(watchedValues.nbrEcheance);
  const jourPrel = (Number(watchedValues.jourPrel) === 30 ? 30 : 10) as JourPrel;
  const ddebut = watchedValues.ddebut;

  // المنتج المختار (لعرض اسمه + سعره المقترح كقيمة افتراضية)
  const selectedProduct: Product | undefined = useMemo(
    () => productsData?.items.find((p) => p.id === productId),
    [productsData, productId]
  );

  // عند اختيار منتج، عبّئ سعر البيع بالسعر المقترح إن كان فارغًا
  useEffect(() => {
    if (selectedProduct?.suggestedPrice != null && sellingPrice === 0) {
      setValue("sellingPrice", selectedProduct.suggestedPrice);
    }
  }, [selectedProduct, sellingPrice, setValue]);

  // حساب تلقائي لمبلغ القسط = سعر البيع / عدد الأقساط (اقتراح فقط — قابل للتعديل)
  const autoAmount = useMemo(() => {
    if (sellingPrice > 0 && nbrEcheance > 0 && amount === 0) {
      const v = Math.round((sellingPrice / nbrEcheance) * 100) / 100;
      return v;
    }
    return null;
  }, [sellingPrice, nbrEcheance, amount]);

  // المعاينة الحيّة لجدول الأقساط
  const installmentsPreview = useMemo<InstallmentPreviewItem[]>(() => {
    if (!ddebut || nbrEcheance < 1) return [];
    let ddebutDate: Date;
    try {
      ddebutDate = fromIso(ddebut);
    } catch {
      return [];
    }
    if (isNaN(ddebutDate.getTime())) return [];
    const dueDates = generateDueDates(ddebutDate, nbrEcheance, jourPrel);
    const dfin = computeDFin(ddebutDate, nbrEcheance, jourPrel);
    return dueDates.map((date, idx) => {
      const { month, year } = getMonthYear(date);
      return {
        sortOrder: idx + 1,
        dueDate: toDisplay(date),
        month,
        year,
        amount: amount > 0 ? amount : 0,
      };
    }).map((p) => ({ ...p, dfin }));
  }, [ddebut, nbrEcheance, jourPrel, amount]);

  const dfinPreview = installmentsPreview.length > 0
    ? installmentsPreview[installmentsPreview.length - 1].dueDate
    : "—";

  // خيارات المنتجات للـ Select
  const productOptions = (productsData?.items ?? []).map((p) => ({
    value: p.id,
    label: `${p.name}${p.suggestedPrice != null ? ` — ${formatDzd(p.suggestedPrice)}` : ""}`,
  }));

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={t("contracts.new")}
      description={`${customer.firstName} ${customer.lastName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="contract-item-form"
            isLoading={createMutation.isLoading}
            disabled={createMutation.isLoading || productId === 0}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="contract-item-form"
        onSubmit={handleSubmit((values) =>
          createMutation.mutateAsync({
            ...values,
            notes: values.notes ? values.notes : undefined,
          })
        )}
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
      >
        {/* العمود الأيسر: الحقول */}
        <div className="space-y-4">
          {/* اختيار المنتج */}
          <div>
            <Label required>{t("contracts.product")}</Label>
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder={t("products.search")}
              leftIcon={<Search className="h-4 w-4" />}
              hasError={!!errors.productId}
            />
            {productOptions.length > 0 ? (
              <Select
                options={productOptions}
                placeholder={productsLoading ? t("common.loading") : t("products.name")}
                hasError={!!errors.productId}
                className="mt-2"
                {...register("productId", { valueAsNumber: true })}
              />
            ) : (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {productsLoading ? t("common.loading") : t("products.noProducts")}
              </p>
            )}
            <FieldError
              error={errors.productId ? t("contracts.product") : null}
            />
          </div>

          {/* سعر البيع + مبلغ القسط */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label required>{t("contracts.sellingPrice")}</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                hasError={!!errors.sellingPrice}
                placeholder="0.00"
                {...register("sellingPrice", { valueAsNumber: true })}
              />
              <FieldError
                error={errors.sellingPrice ? t(errors.sellingPrice.message as never) : null}
              />
            </div>
            <div>
              <Label required>{t("contracts.amount")}</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                hasError={!!errors.amount}
                placeholder={autoAmount != null ? String(autoAmount) : "0.00"}
                {...register("amount", { valueAsNumber: true })}
              />
              {autoAmount != null && amount === 0 && (
                <button
                  type="button"
                  onClick={() => setValue("amount", autoAmount)}
                  className="mt-1 text-xs text-[var(--color-primary-600)] hover:underline"
                >
                  {t("common.apply")}: {formatDzd(autoAmount)}
                </button>
              )}
              <FieldError
                error={errors.amount ? t(errors.amount.message as never) : null}
              />
            </div>
          </div>

          {/* عدد الأقساط + يوم الاقتطاع */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label required>{t("contracts.nbrEcheance")}</Label>
              <Input
                type="number"
                min="1"
                max="120"
                inputMode="numeric"
                hasError={!!errors.nbrEcheance}
                placeholder="1"
                {...register("nbrEcheance", { valueAsNumber: true })}
              />
              <FieldError
                error={errors.nbrEcheance ? t(errors.nbrEcheance.message as never) : null}
              />
            </div>
            <div>
              <Label required>{t("contracts.jourPrel")}</Label>
              <Select
                options={[
                  { value: 10, label: t("debits.jourPrel10") },
                  { value: 30, label: t("debits.jourPrel30") },
                ]}
                hasError={!!errors.jourPrel}
                {...register("jourPrel", { valueAsNumber: true })}
              />
              <FieldError
                error={errors.jourPrel ? t("validation.invalid") : null}
              />
            </div>
          </div>

          {/* تاريخ أول اقتطاع */}
          <div>
            <Label required>{t("contracts.ddebut")}</Label>
            <input
              type="date"
              className="yc-input"
              {...register("ddebut")}
            />
            <FieldError error={errors.ddebut ? t("validation.date") : null} />
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("contracts.dfin")}: <span className="font-mono">{dfinPreview}</span>
            </p>
          </div>

          {/* ملاحظات */}
          <div>
            <Label>{t("common.notes")}</Label>
            <Textarea
              rows={2}
              maxLength={500}
              placeholder={t("common.notes")}
              hasError={!!errors.notes}
              {...register("notes")}
            />
          </div>
        </div>

        {/* العمود الأيمن: معاينة جدول الأقساط */}
        <div>
          <Card className="!p-0">
            <CardHeader
              title={t("contracts.installmentsPreview")}
              description={`${installmentsPreview.length} ${t("debits.installments")}`}
              className="px-4 pt-4"
            />
            <div className="max-h-[400px] overflow-y-auto">
              {installmentsPreview.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={t("common.noData")}
                    description={t("contracts.installmentsPreview")}
                    icon={<CalendarClock className="h-8 w-8" />}
                  />
                </div>
              ) : (
                <table className="yc-table">
                  <thead>
                    <tr>
                      <th className="text-start">#</th>
                      <th className="text-start">{t("debits.dueDate")}</th>
                      <th className="text-end">{t("contracts.amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {installmentsPreview.map((p) => (
                      <tr key={p.sortOrder}>
                        <td className="text-sm text-[var(--text-muted)]">{p.sortOrder}</td>
                        <td className="font-mono text-sm text-[var(--text-primary)]">
                          {p.dueDate}
                        </td>
                        <td className="text-end text-sm font-medium text-[var(--text-secondary)]">
                          {formatDzd(p.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[var(--border-light)]">
                      <td colSpan={2} className="text-start text-sm font-semibold text-[var(--text-primary)]">
                        {t("common.total")}
                      </td>
                      <td className="text-end font-semibold text-[var(--text-primary)]">
                        {formatDzd(
                          installmentsPreview.reduce((s, p) => s + p.amount, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </Card>

          {canViewCost && selectedProduct?.costPrice != null && sellingPrice > 0 && (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              {t("products.costPrice")}: {formatDzd(selectedProduct.costPrice)} →{" "}
              <span className="font-semibold text-[var(--color-success-600)]">
                {formatDzd(sellingPrice - selectedProduct.costPrice)}
              </span>
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}

// ============================================================
// Helpers مشتركة
// ============================================================

interface InstallmentPreviewItem {
  sortOrder: number;
  dueDate: string;
  month: number;
  year: number;
  amount: number;
  dfin: string;
}

// شارة حالة العقد/البند
function ContractStatusBadge({ status }: { status: Contract["status"] }) {
  const { t } = useTranslation();
  if (status === "active") return <Badge color="green">{t("contracts.statusActive")}</Badge>;
  if (status === "completed") return <Badge color="blue">{t("contracts.statusCompleted")}</Badge>;
  return <Badge color="red">{t("contracts.statusCancelled")}</Badge>;
}

// يترجم رسالة خطأ من الـ backend (مفاتيح validation أو رسائل عربية مباشرة)
function translateError(
  err: string,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  if (!err) return t("errors.unknown");
  if (err.startsWith("validation.")) return t(err as never) ?? err;
  // مفاتيح مثل "contracts.customer" ترجع من الـ backend أحيانًا
  if (err.startsWith("contracts.") || err.startsWith("customers.") || err.startsWith("products.")) {
    return t(err as never) ?? err;
  }
  return err;
}
