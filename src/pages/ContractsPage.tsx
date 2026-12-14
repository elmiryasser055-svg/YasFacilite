// frontend/src/pages/ContractsPage.tsx
// YasFacilite — صفحة العقود (F3).
// تدفّق: اختيار زبون → عرض عقوده → عرض بنود عقد → إضافة بند (مع معاينة الأقساط) → حذف بند.
//
// ملاحظة معمارية: لا يوجد "إنشاء عقد" مستقل في الـ backend.
// العقد الأب يُنشأ ضمنيًا عند إضافة أول بند لزبون في سنة معيّنة.
// الوحدة التي يتعامل معها المستخدم هي البند (ContractItem).
//
// نافذة إنشاء البند أصبحت مكوّنًا مشتركًا:
//   components/contracts/CreateContractItemModal.tsx
// (تُستعمل أيضًا في صفحة الزبائن بعد تسجيل زبون جديد — تدفق: زبون → عقد → طباعة).
//
// فئات الاقتطاع تُسجل من المستخدم (التسجيل الأولي أو الإعدادات) وتُجلب
// من قاعدة البيانات — عمود "الفئة" في جدول البنود يعرض فئة كل بند
// (اسم + حساب CCP) بجلبه من categories:list.
//
// قنوات IPC:
//   - customers:search        → اختيار الزبون
//   - contracts:getByCustomer  → عقود زبون (مُجمّعة حسب السنة)
//   - contractItems:getByContract → بنود عقد
//   - contracts:getInstallments → دفعات العقد (الأقساط) عند تحديد عقد
//   - contracts:createItem     → إضافة بند (عبر المكوّن المشترك)
//   - contractItems:delete     → حذف بند مع أقساطه
//   - categories:list          → فئات الاقتطاع (عرض فئة كل بند + حسابها)
//
// الصلاحيات: contracts.create / contracts.delete (الرؤية لكل الأدوار)

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
  Receipt,
  ChevronLeft,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import { CreateContractItemModal } from "../components/contracts/CreateContractItemModal";
import {
  Button,
  Input,
  DataTable,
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
import { formatDzd, formatDzdInt, formatDate } from "../lib/format";
import { ipcErrorMessage } from "../lib/translateError";
import type {
  CategoryResult,
  Customer,
  Contract,
  ContractItem,
  Installment,
  InstallmentStatus,
} from "../types";

// ============================================================
// Constants
// ============================================================
const CUSTOMER_PAGE_SIZE = 10;
const CUSTOMER_SEARCH_PREFIX = "contracts:cust-search";
const SEARCH_DEBOUNCE_MS = 300;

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
      invalidateIpcQueryPrefix(`contracts:getInstallments:${selectedContract?.id}`);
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

      {/* دفعات العقد المختار — كل أقساط بنوده مع حالتها */}
      {selectedContract && (
        <ContractInstallments contract={selectedContract} />
      )}

      {/* نافذة إضافة بند — المكوّن المشترك */}
      {showCreateModal && (
        <CreateContractItemModal
          customer={selectedCustomer}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            // إعادة جلب عقود الزبون + البنود + الدفعات
            invalidateIpcQueryPrefix(`contracts:getByCustomer:${selectedCustomer.id}`);
            if (selectedContract) {
              invalidateIpcQueryPrefix(
                `contractItems:getByContract:${selectedContract.id}`
              );
              invalidateIpcQueryPrefix(
                `contracts:getInstallments:${selectedContract.id}`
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
  // [إصلاح البحث بالمسافات] النص المُرسل للـ backend = بعد الـ debounce + قصّ الفراغات
  // الطرفية — كتابة مسافة (أو مسافات فقط) لا تُطلق بحثًا فاشلًا ولا تُلوّث الكاش.
  const { debounced: debouncedRawQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const debouncedQuery = debouncedRawQuery.trim();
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
        emptyDescription={
          searchInput.trim() ? t("common.noResults") : t("customers.noCustomers")
        }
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

  // فئات الاقتطاع — تُجلب من قاعدة البيانات (سجّلها المستخدم في
  // التسجيل الأولي أو الإعدادات). عمود "الفئة" يعرض فئة كل بند
  // (اسم + حساب CCP الموجَّه إليه وصل DEMANDE DE PRELEVEMENT).
  // كل الفئات (حتى الموقوفة) لأن بنودًا قديمة قد ترتبط بفئة موقوفة.
  const { data: categoriesData } = useIpcQuery(
    "categories:list",
    null as never,
    { cacheKey: "categories:list:all" }
  );
  const categories = (categoriesData ?? []) as CategoryResult[];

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
      key: "category",
      header: t("contracts.category"),
      sortValue: (i) =>
        categories.find((c) => c.id === i.categoryId)?.name ?? "",
      render: (i) => {
        const cat = categories.find((c) => c.id === i.categoryId);
        return cat ? (
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {cat.name}
            </p>
            <p className="font-mono text-xs text-[var(--text-muted)]" dir="ltr">
              CCP {cat.ccpKey ? `${cat.ccpAccount} / ${cat.ccpKey}` : cat.ccpAccount}
            </p>
          </div>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            {t("contracts.categoryNone")}
          </span>
        );
      },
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
// دفعات العقد (الأقساط) — تظهر عند تحديد زبون ثم عقد
// ============================================================
// كل أقساط بنود العقد المختار بجلبها من contracts:getInstallments:
//   - الأصل المقسّم (status="split") مستبعد server-side — أجزاؤه
//     تظهر مكانها بمراجع FP...-N وشارة «جزء i من N».
//   - الملخص: عدد الأقساط + الإجمالي + المقتطع (deducted + manual_paid)
//     + المعلّق — نفس حسابات تقارير التحصيل.
//   - ربط القسط ببند عقده عبر المرجع: أجزاء التقسيم تحمل مرجع الأصل
//     مضافًا إليه "-N" لذا نُقارن بالجزء قبل الشرطة.
function ContractInstallments({ contract }: { contract: Contract }) {
  const { t } = useTranslation();

  // دفعات (أقساط) العقد
  const {
    data: installments,
    isLoading,
    error,
  } = useIpcQuery(
    "contracts:getInstallments",
    { id: contract.id },
    { cacheKey: `contracts:getInstallments:${contract.id}` }
  );

  const list = installments ?? [];

  // ملخص الدفعات — المحصّل = deducted + manual_paid (نفس تقارير التحصيل)
  const totals = { count: list.length, total: 0, collected: 0, pending: 0 };
  for (const inst of list) {
    totals.total += inst.amount;
    if (inst.status === "deducted" || inst.status === "manual_paid") {
      totals.collected += inst.amount;
    } else if (inst.status === "pending") {
      totals.pending += inst.amount;
    }
  }

  // بنود العقد — لعرض اسم الجهاز تحت مرجع كل قسط
  const { data: items } = useIpcQuery(
    "contractItems:getByContract",
    { id: contract.id },
    { cacheKey: `contractItems:getByContract:${contract.id}` }
  );
  const itemsByReference = new Map<string, ContractItem>(
    (items ?? []).map((i) => [i.reference, i] as const)
  );

  const columns: Column<Installment>[] = [
    {
      key: "item",
      header: t("contracts.reference"),
      sortValue: (i) => i.reference,
      render: (i) => {
        const item = itemsByReference.get(i.reference.split("-")[0]);
        return (
          <div className="min-w-0">
            <p
              className="truncate font-mono text-sm font-semibold text-[var(--text-primary)]"
              dir="ltr"
            >
              {i.reference}
            </p>
            {item && (
              <p className="truncate text-xs text-[var(--text-muted)]">
                {item.productNameSnapshot}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "sortOrder",
      header: t("contracts.installmentNo"),
      sortValue: (i) => i.sortOrder,
      render: (i) => (
        <div className="text-sm text-[var(--text-primary)]">
          <span className="font-semibold">{i.sortOrder}</span>
          {i.splitIndex != null && i.splitTotal != null && (
            <span className="ms-1.5 text-xs text-[var(--text-muted)]">
              ({t("debits.partOf", { index: i.splitIndex, total: i.splitTotal })})
            </span>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: t("contracts.amount"),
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
      header: t("contracts.dueDate"),
      sortValue: (i) => i.dueDate,
      render: (i) => (
        <span className="font-mono text-sm text-[var(--text-secondary)]">
          {formatDate(i.dueDate)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("contracts.status"),
      sortValue: (i) => i.status,
      render: (i) => <InstallmentStatusBadge status={i.status} />,
    },
  ];

  return (
    <Card className="!p-0">
      <CardHeader
        title={t("contracts.installmentsTitle")}
        description={t("contracts.installmentsDesc")}
        className="px-4 pt-4"
      />
      <CardContent className="!pt-0">
        <DataTable<Installment>
          columns={columns}
          rows={list}
          rowKey={(i) => i.id}
          isLoading={isLoading}
          loadingRows={4}
          emptyTitle={t("contracts.noInstallments")}
          emptyIcon={<Receipt className="h-8 w-8" />}
          toolbar={
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
              <span className="flex items-center gap-1.5">
                <Receipt className="h-4 w-4" />
                <span className="font-semibold text-[var(--text-primary)]">
                  {totals.count}
                </span>
                <span>{t("contracts.installment")}</span>
              </span>
              <span>
                {t("contracts.totalAll")}:{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {formatDzdInt(totals.total)}
                </span>
              </span>
              <span>
                {t("debits.status.deducted")}:{" "}
                <span className="font-semibold text-[var(--color-success-600)]">
                  {formatDzdInt(totals.collected)}
                </span>
              </span>
              <span>
                {t("debits.status.pending")}:{" "}
                <span className="font-semibold text-[var(--color-warning-600)]">
                  {formatDzdInt(totals.pending)}
                </span>
              </span>
            </div>
          }
        />
        {error && (
          <p className="mt-2 text-sm text-[var(--color-danger-600)]">
            {ipcErrorMessage(error, t)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// Helpers مشتركة
// ============================================================

// شارة حالة العقد/البند
function ContractStatusBadge({ status }: { status: Contract["status"] }) {
  const { t } = useTranslation();
  if (status === "active") return <Badge color="green">{t("contracts.statusActive")}</Badge>;
  if (status === "completed") return <Badge color="blue">{t("contracts.statusCompleted")}</Badge>;
  return <Badge color="red">{t("contracts.statusCancelled")}</Badge>;
}

// شارة حالة القسط — نفس ألوان وترجمات شاشة الاقتطاعات (debits.status.*)
function InstallmentStatusBadge({ status }: { status: InstallmentStatus }) {
  const { t } = useTranslation();
  const colorMap: Record<InstallmentStatus, "green" | "blue" | "amber" | "red" | "coral"> = {
    pending: "amber",
    deducted: "green",
    rejected: "red",
    opposition: "coral",
    account_closed: "red",
    manual_paid: "blue",
    // أصل مقسّم — لا يصل أصلًا (مُستبعد server-side) — للاتمامة فقط
    split: "blue",
  };
  return <Badge color={colorMap[status]}>{t(`debits.status.${status}` as never)}</Badge>;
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