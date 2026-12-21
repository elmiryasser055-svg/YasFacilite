// frontend/src/pages/ContractsPage.tsx
// YasFacilite — صفحة العقود (F3) — هيكل جديد لتجربة استخدام أفضل.
//
// تدفّق الصفحة:
//   اختيار زبون → بطاقة الزبون → شريط عقوده (Pills) → ملخص العقد المختار
//   → بنود العقد كبطاقات قابلة للطي، ودفعات (أقساط) كل بند تظهر تحته مباشرة.
//
// لماذا هذا الهيكل؟ (تجربة مستخدم أفضل)
//   - كان العرض سابقًا: قائمة عقود جانبية + جدول بنود + جدول دفعات أسفل الصفحة،
//     فكان يجب التمرير والمطابقة الذهنية بين مراجع البنود ودفعاتها.
//   - الآن: الدفعات تجتمع تحت بندِها مباشرة مع شريط تحصيل لكل بند،
//     والملخص المالي للعقد (الإجمالي/المقتطع/المعلّق) أعلى الصفحة في لمحة واحدة.
//
// ملاحظة معمارية: لا يوجد "إنشاء عقد" مستقل في الـ backend.
// العقد الأب يُنشأ ضمنيًا عند إضافة أول بند لزبون في سنة معيّنة.
// الوحدة التي يتعامل معها المستخدم هي البند (ContractItem).
//
// نافذة إنشاء البند مكوّن مشترك:
//   components/contracts/CreateContractItemModal.tsx
// (تُستعمل أيضًا في صفحة الزبائن بعد تسجيل زبون جديد — تدفق: زبون → عقد → طباعة).
//
// فئات الاقتطاع تُسجل من المستخدم (التسجيل الأولي أو الإعدادات) وتُجلب
// من قاعدة البيانات — كل بند يعرض فئته (اسم + حساب CCP) بجلبه من categories:list.
//
// قنوات IPC:
//   - customers:search            → اختيار الزبون
//   - contracts:getByCustomer     → عقود زبون (شريط العقود)
//   - contractItems:getByContract → بنود عقد
//   - contracts:getInstallments   → دفعات العقد (الأقساط) — تُجمّع حسب البند
//   - contracts:createItem        → إضافة بند (عبر المكوّن المشترك)
//   - contractItems:delete        → حذف بند مع أقساطه
//   - contracts:delete            → حذف العقد كامل (بنوده وأقساطه معه)
//   - categories:list             → فئات الاقتطاع (عرض فئة كل بند + حسابها)
//
// الصلاحيات: contracts.create / contracts.delete (الرؤية لكل الأدوار)

import { useEffect, useMemo, useState } from "react";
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
  ChevronDown,
  Phone,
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
  // زبون محذوف بخيار «الإبقاء على عقوده» — عقوده تُعرض للسجل فقط:
  // بلا زر «عقد جديد» (backend يرفض الإنشاء لزبون محذوف) مع ملاحظة واضحة.
  const isDeletedCustomer = selectedCustomer?.deletedAt != null;

  // نافذة الإنشاء
  const [showCreateModal, setShowCreateModal] = useState(false);
  // تأكيد الحذف (بند)
  const [deleteTarget, setDeleteTarget] = useState<ContractItem | null>(null);
  // تأكيد الحذف (العقد كامل)
  const [deleteContractTarget, setDeleteContractTarget] = useState<Contract | null>(null);

  // delete mutation — على مستوى أعلى المكون (قواعد الـ hooks)
  const deleteMutation = useIpcMutation("contractItems:delete", {
    onSuccess: () => {
      toast.success(t("contracts.deleted"));
      // الإبطال تلقائي: useIpcMutation يُبطل كل الكاش ويُبلغ المكوّنات
      // المركّبة فورًا (طبقة إدارة الحالة) — بلا إبطال يدوي لكل بادئة.
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // deleteContract mutation — حذف العقد المختار بكل بنوده وأقساطه.
  // الأقساط المحذوفة تغيّر أرقام شاشة الاقتطاعات وكل التقارير — الإبطال
  // تلقائي الآن: useIpcMutation يُبطل كل الكاش ويُبلغ كل المكوّنات
  // المركّبة فورًا (طبقة إدارة الحالة)، فلا حاجة لتعداد البادئات يدويًا.
  const deleteContractMutation = useIpcMutation("contracts:delete", {
    onSuccess: () => {
      toast.success(t("contracts.contractDeleted"));
      // إزالة الاختيار — التأثير التلقائي يعيد اختيار أول عقد متبقٍ
      setSelectedContract(null);
      setDeleteContractTarget(null);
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
  // الطبقة 2 + 3: مساحة عمل عقود الزبون المختار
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
            {canCreate && !isDeletedCustomer && (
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

      {/* زبون محذوف بعقود محفوظة — ملاحظة توضح أن العرض للسجل فقط */}
      {isDeletedCustomer && (
        <p className="rounded-xl border border-[var(--color-danger-500)] bg-[var(--color-danger-50)] px-4 py-2.5 text-sm text-[var(--color-danger-700)]">
          {t("contracts.deletedCustomerNote")}
        </p>
      )}

      {/* مساحة عمل الزبون: بطاقة + شريط عقود + ملخص + بنود بدفعاتها */}
      <CustomerContractsWorkspace
        customer={selectedCustomer}
        selectedContract={selectedContract}
        onSelectContract={setSelectedContract}
        canDelete={canDelete}
        onDeleteItem={setDeleteTarget}
        onDeleteContract={setDeleteContractTarget}
      />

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

      {/* تأكيد حذف العقد كامل — العقد + كل بنوده وأقساطه */}
      <ConfirmDialog
        open={deleteContractTarget !== null}
        title={t("contracts.deleteContractConfirm")}
        description={
          deleteContractTarget
            ? `${deleteContractTarget.year} — #${String(deleteContractTarget.sequence).padStart(4, "0")} · ${t("contracts.deleteContractWarning")}`
            : undefined
        }
        confirmLabel={t("common.delete")}
        variant="danger"
        isLoading={deleteContractMutation.isLoading}
        onConfirm={async () => {
          if (!deleteContractTarget) return;
          await deleteContractMutation.mutateAsync({ id: deleteContractTarget.id });
        }}
        onCancel={() => setDeleteContractTarget(null)}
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

  // includeDeleted: عقد الزبون المحذوف بخيار «الإبقاء على عقوده» يبقى
  // قابلًا للتصفح — يظهر الزبون المحذوف هنا (بشارة) ما دام يملك عقدًا
  // غير محذوف (فلتر backend). هذه القائمة لصفحة العقود وحدها.
  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "customers:search",
    { query: debouncedQuery, page, pageSize: CUSTOMER_PAGE_SIZE, includeDeleted: true },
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
            <p className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <span className="truncate">
                {c.firstName} {c.lastName}
              </span>
              {c.deletedAt && (
                <span className="shrink-0 rounded-full border border-[var(--color-danger-500)] px-1.5 py-px text-[10px] font-semibold text-[var(--color-danger-600)]">
                  {t("contracts.deletedCustomerBadge")}
                </span>
              )}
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
// الطبقة 2 + 3: مساحة عمل عقود الزبون المختار
// ============================================================
// الهيكل الجديد بعد تحديد زبون:
//   بطاقة الزبون → شريط العقود (Pills) → ملخص العقد المختار
//   → بنود العقد مع دفعاتها تحت كل بند مباشرة.
function CustomerContractsWorkspace({
  customer,
  selectedContract,
  onSelectContract,
  canDelete,
  onDeleteItem,
  onDeleteContract,
}: {
  customer: Customer;
  selectedContract: Contract | null;
  onSelectContract: (c: Contract | null) => void;
  canDelete: boolean;
  onDeleteItem: (item: ContractItem) => void;
  onDeleteContract: (c: Contract) => void;
}) {
  const { t } = useTranslation();

  // جلب كل عقود الزبون
  const {
    data: contracts,
    isLoading: contractsLoading,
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

  // جلب دفعات (أقساط) العقد المختار — كل أقساط بنوده
  const {
    data: installments,
    isLoading: installmentsLoading,
    error: installmentsError,
  } = useIpcQuery(
    "contracts:getInstallments",
    { id: selectedContract?.id ?? 0 },
    {
      cacheKey: selectedContract
        ? `contracts:getInstallments:${selectedContract.id}`
        : "contracts:getInstallments:none",
      enabled: !!selectedContract,
    }
  );

  // فئات الاقتطاع — لعرض فئة كل بند ووجهة استقطاعه.
  // كل الفئات (حتى الموقوفة) لأن بنودًا قديمة قد ترتبط بفئة موقوفة.
  const { data: categoriesData } = useIpcQuery(
    "categories:list",
    null as never,
    { cacheKey: "categories:list:all" }
  );
  const categories = (categoriesData ?? []) as CategoryResult[];

  // عند تحميل العقود، اختر الأول تلقائيًا إن لم يوجد اختيار
  useEffect(() => {
    if (contracts && contracts.length > 0 && !selectedContract) {
      onSelectContract(contracts[0]);
    }
  }, [contracts, selectedContract, onSelectContract]);

  const contractList = contracts ?? [];

  // لا عقود لهذا الزبون — حالة فارغة واضحة
  if (!contractsLoading && contractList.length === 0) {
    return (
      <EmptyState
        title={t("contracts.noContracts")}
        description={t("contracts.customer")}
        icon={<FileText className="h-8 w-8" />}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* بطاقة معلومات الزبون */}
      <CustomerBanner
        customer={customer}
        contractsCount={contractList.length}
        isLoading={contractsLoading}
      />

      {/* شريط اختيار العقد */}
      <ContractSelector
        contracts={contractList}
        selected={selectedContract}
        onSelect={onSelectContract}
        isLoading={contractsLoading}
      />

      {/* ملخص العقد المختار + بنوده مع دفعاته */}
      {selectedContract && (
        <>
          {/* عنوان الملخص + زر حذف العقد — الحذف يصيب العقد المختار وحده */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t("contracts.selectedContract")}
              <span className="ms-2 font-mono text-xs text-[var(--text-muted)]" dir="ltr">
                {selectedContract.year} · #{String(selectedContract.sequence).padStart(4, "0")}
              </span>
            </h3>
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => onDeleteContract(selectedContract)}
              >
                {t("contracts.deleteContract")}
              </Button>
            )}
          </div>

          <ContractSummary
            items={items ?? []}
            installments={installments ?? []}
            isLoading={itemsLoading || installmentsLoading}
          />

          {/* خطأ جلب الدفعات — كما في الهيكل السابق */}
          {installmentsError && (
            <p className="text-sm text-[var(--color-danger-600)]">
              {ipcErrorMessage(installmentsError, t)}
            </p>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {t("contracts.items")}
              </h3>
              {!itemsLoading && (
                <span className="text-xs text-[var(--text-muted)]">
                  {(items ?? []).length} {t("contracts.itemsShort")}
                </span>
              )}
            </div>
            <ContractItemsWithPayments
              contract={selectedContract}
              items={items ?? []}
              installments={installments ?? []}
              categories={categories}
              isLoading={itemsLoading}
              paymentsLoading={installmentsLoading}
              canDelete={canDelete}
              onDeleteItem={onDeleteItem}
            />
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// بطاقة الزبون — الاسم + CCP + الهاتف + عدد العقود
// ============================================================
function CustomerBanner({
  customer,
  contractsCount,
  isLoading,
}: {
  customer: Customer;
  contractsCount: number;
  isLoading: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-700)]">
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
          <div className="flex flex-wrap items-center gap-2">
            {customer.phone && (
              <span
                className="flex items-center gap-1.5 rounded-full bg-[var(--bg-hover)] px-3 py-1.5 text-sm text-[var(--text-secondary)]"
                dir="ltr"
              >
                <Phone className="h-3.5 w-3.5" />
                {customer.phone}
              </span>
            )}
            {!isLoading && contractsCount > 0 && (
              <span className="flex items-center gap-1.5 rounded-full bg-[var(--color-primary-100)] px-3 py-1.5 text-sm font-medium text-[var(--color-primary-700)]">
                <FileText className="h-3.5 w-3.5" />
                {t("contracts.countLabel", { count: contractsCount })}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// شريط اختيار العقد — Pills أفقية بدل العمود الجانبي
// ============================================================
// كل حبّة: سنة العقد + اللاحقة (#NNNN) + شارة الحالة.
// الاختيار التلقائي لأول عقد يتم في CustomerContractsWorkspace.
function ContractSelector({
  contracts,
  selected,
  onSelect,
  isLoading,
}: {
  contracts: Contract[];
  selected: Contract | null;
  onSelect: (c: Contract | null) => void;
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-10 w-36 animate-pulse-soft rounded-full bg-[var(--bg-hover)]"
          />
        ))}
      </div>
    );
  }

  if (contracts.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {contracts.map((c) => {
        const isActive = selected?.id === c.id;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect(c)}
            className={
              "flex items-center gap-2.5 rounded-full border px-4 py-2 transition-all " +
              (isActive
                ? "border-[var(--color-primary-500)] bg-[var(--color-primary-100)]"
                : "border-[var(--glass-border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]")
            }
          >
            <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
              {c.year}
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              #{String(c.sequence).padStart(4, "0")}
            </span>
            <ContractStatusBadge status={c.status} />
          </button>
        );
      })}
    </div>
  );
}

// ============================================================
// ملخص العقد المختار — أرقام مالية + شريط نسبة التحصيل
// ============================================================
// الملخص: عدد البنود + إجمالي الأقساط + المقتطع (deducted + manual_paid)
// + المعلّق (pending) — نفس حسابات تقارير التحصيل — ونسبة التحصيل كشريط تقدم.
function ContractSummary({
  items,
  installments,
  isLoading,
}: {
  items: ContractItem[];
  installments: Installment[];
  isLoading: boolean;
}) {
  const { t } = useTranslation();

  const totals = { items: items.length, total: 0, collected: 0, pending: 0 };
  for (const inst of installments) {
    totals.total += inst.amount;
    if (inst.status === "deducted" || inst.status === "manual_paid") {
      totals.collected += inst.amount;
    } else if (inst.status === "pending") {
      totals.pending += inst.amount;
    }
  }
  const pct =
    totals.total > 0 ? Math.round((totals.collected / totals.total) * 100) : 0;

  const blocks: {
    label: string;
    value: string;
    valueClass: string;
    dotClass?: string;
  }[] = [
    {
      label: t("contracts.itemsShort"),
      value: String(totals.items),
      valueClass: "text-[var(--text-primary)]",
    },
    {
      label: t("contracts.totalAll"),
      value: formatDzdInt(totals.total),
      valueClass: "text-[var(--text-primary)]",
    },
    {
      label: t("debits.status.deducted"),
      value: formatDzdInt(totals.collected),
      valueClass: "text-[var(--color-success-600)]",
      dotClass: "bg-[var(--color-success-500)]",
    },
    {
      label: t("debits.status.pending"),
      value: formatDzdInt(totals.pending),
      valueClass: "text-[var(--color-warning-600)]",
      dotClass: "bg-[var(--color-warning-600)]",
    },
  ];

  return (
    <Card>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse-soft rounded-xl bg-[var(--bg-hover)]"
              />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {blocks.map((b) => (
                <div key={b.label} className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    {b.dotClass && (
                      <span className={"h-2 w-2 rounded-full " + b.dotClass} />
                    )}
                    {b.label}
                  </p>
                  <p className={"mt-1 truncate text-xl font-bold " + b.valueClass}>
                    {b.value}
                  </p>
                </div>
              ))}
            </div>

            {/* شريط نسبة التحصيل */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t("contracts.collectionProgress")}</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {pct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
                <div
                  className="h-full rounded-full bg-[var(--color-success-500)] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// بنود العقد مع دفعاتها — بطاقات قابلة للطي
// ============================================================
// كل بند = بطاقة: المرجع + الجهاز + الخطة + الحالة، وتحت سطحها:
//   - الفئة ووجهة الاستقطاع وسعر البيع
//   - شريط تحصيل البند (المقتطع / الإجمالي)
//   - أقساط البند مرتبة (رقم، استحقاق، مبلغ، حالة، شارة «جزء i من N»)
// الدفعات تُجمّع حسب البند عبر المرجع: أجزاء التقسيم تحمل مرجع الأصل
// مضافًا إليه "-N" لذا نُقارن بالجزء قبل الشرطة.
function ContractItemsWithPayments({
  contract,
  items,
  installments,
  categories,
  isLoading,
  paymentsLoading,
  canDelete,
  onDeleteItem,
}: {
  contract: Contract;
  items: ContractItem[];
  installments: Installment[];
  categories: CategoryResult[];
  isLoading: boolean;
  paymentsLoading: boolean;
  canDelete: boolean;
  onDeleteItem: (item: ContractItem) => void;
}) {
  const { t } = useTranslation();

  // حالة الطي — البنود مفتوحة افتراضيًا (الدفعات هي جوهر الصفحة)
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());

  // عند تغيير العقد المختار أعد فتح كل البنود
  useEffect(() => {
    setCollapsedIds(new Set());
  }, [contract.id]);

  const toggleItem = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // تجميع أقساط العقد حسب بندِها + ترتيبها داخل البند
  const installmentsByItem = useMemo(() => {
    const map = new Map<string, Installment[]>();
    for (const inst of installments) {
      const key = inst.reference.split("-")[0];
      const arr = map.get(key);
      if (arr) arr.push(inst);
      else map.set(key, [inst]);
    }
    for (const arr of map.values()) {
      arr.sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          (a.splitIndex ?? 0) - (b.splitIndex ?? 0) ||
          a.id - b.id
      );
    }
    return map;
  }, [installments]);

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse-soft rounded-2xl bg-[var(--bg-hover)]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={t("contracts.noItems")}
        icon={<Package className="h-8 w-8" />}
      />
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <ItemWithPaymentsCard
          key={item.id}
          item={item}
          installments={installmentsByItem.get(item.reference) ?? []}
          categories={categories}
          collapsed={collapsedIds.has(item.id)}
          onToggle={() => toggleItem(item.id)}
          paymentsLoading={paymentsLoading}
          canDelete={canDelete}
          onDelete={() => onDeleteItem(item)}
        />
      ))}
    </div>
  );
}

// ============================================================
// بطاقة بند مع دفعاته
// ============================================================
function ItemWithPaymentsCard({
  item,
  installments,
  categories,
  collapsed,
  onToggle,
  paymentsLoading,
  canDelete,
  onDelete,
}: {
  item: ContractItem;
  installments: Installment[];
  categories: CategoryResult[];
  collapsed: boolean;
  onToggle: () => void;
  paymentsLoading: boolean;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();

  const cat = categories.find((c) => c.id === item.categoryId);

  // تقدم تحصيل البند — المحصّل = deducted + manual_paid (نفس حسابات الملخص)
  const total = installments.reduce((s, i) => s + i.amount, 0);
  const collected = installments.reduce(
    (s, i) =>
      s + (i.status === "deducted" || i.status === "manual_paid" ? i.amount : 0),
    0
  );
  const pct = total > 0 ? Math.round((collected / total) * 100) : 0;

  return (
    <Card className="!p-0 overflow-hidden">
      {/* رأس البند — مرجع + جهاز + الخطة + حالة (+ حذف) */}
      <div className="flex flex-wrap items-center gap-3 p-4">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
          aria-expanded={!collapsed}
        >
          <ChevronDown
            className={
              "h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform " +
              (collapsed ? "-rotate-90" : "")
            }
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span
                className="font-mono text-sm font-bold text-[var(--text-primary)]"
                dir="ltr"
              >
                {item.reference}
              </span>
              <span className="truncate text-sm text-[var(--text-secondary)]">
                {item.productNameSnapshot}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {formatDzd(item.amount)} × {item.nbrEcheance}
              {" · "}
              {formatDate(item.ddebut)}
              {" → "}
              <span className="font-mono" dir="ltr">
                {item.dfin}
              </span>
            </p>
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <ContractStatusBadge status={item.status} />
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={onDelete}
            >
              {t("common.delete")}
            </Button>
          )}
        </div>
      </div>

      {/* تفاصيل البند + دفعاته */}
      {!collapsed && (
        <CardContent className="space-y-4 !pt-0">
          {/* الجهاز + سعر البيع + الفئة ووجهة الاستقطاع */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-xl bg-[var(--bg-hover)] px-3.5 py-2.5 text-sm">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Package className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              {item.productNameSnapshot}
            </span>
            <span className="text-[var(--text-secondary)]">
              {t("contracts.sellingPrice")}:{" "}
              <span className="font-semibold text-[var(--text-primary)]">
                {formatDzd(item.sellingPrice)}
              </span>
            </span>
            {cat ? (
              <span className="min-w-0 text-[var(--text-secondary)]">
                {t("contracts.category")}:{" "}
                <span className="font-medium text-[var(--text-primary)]">
                  {cat.name}
                </span>
                <span
                  className="ms-2 font-mono text-xs text-[var(--text-muted)]"
                  dir="ltr"
                >
                  CCP{" "}
                  {cat.ccpKey ? `${cat.ccpAccount} / ${cat.ccpKey}` : cat.ccpAccount}
                </span>
              </span>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                {t("contracts.categoryNone")}
              </span>
            )}
          </div>

          {/* شريط تحصيل البند */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
              <span>{t("contracts.collectionProgress")}</span>
              <span>
                <span className="font-semibold text-[var(--color-success-600)]">
                  {formatDzdInt(collected)}
                </span>
                {" / "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {formatDzdInt(total)}
                </span>
                <span className="ms-1.5 font-semibold text-[var(--text-primary)]">
                  {pct}%
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
              <div
                className="h-full rounded-full bg-[var(--color-success-500)] transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {/* أقساط البند */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">
              {t("contracts.itemInstallments")} ({installments.length})
            </p>
            {paymentsLoading ? (
              <div className="space-y-1.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-8 animate-pulse-soft rounded-lg bg-[var(--bg-hover)]"
                  />
                ))}
              </div>
            ) : installments.length === 0 ? (
              <p className="rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-xs text-[var(--text-muted)]">
                {t("contracts.noInstallments")}
              </p>
            ) : (
              <div>
                {installments.map((inst) => (
                  <InstallmentRow key={inst.id} inst={inst} />
                ))}
              </div>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ============================================================
// صف قسط واحد داخل بطاقة البند
// ============================================================
function InstallmentRow({ inst }: { inst: Installment }) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[var(--bg-hover)] py-2 text-sm first:border-t-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-100)] font-mono text-xs font-bold text-[var(--color-primary-700)]">
          {inst.sortOrder}
        </span>
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {formatDate(inst.dueDate)}
        </span>
        {inst.splitIndex != null && inst.splitTotal != null && (
          <span className="text-xs text-[var(--text-muted)]">
            ({t("debits.partOf", { index: inst.splitIndex, total: inst.splitTotal })})
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="font-semibold text-[var(--text-primary)]">
          {formatDzd(inst.amount)}
        </span>
        <InstallmentStatusBadge status={inst.status} />
      </div>
    </div>
  );
}

// ============================================================
// Helpers مشتركة
// ============================================================

// شارة حالة العقد/البند
// «متوقف» = الاقتطاع متوقف — أُوقف اقتطاع العقد برسالة توقيف الاقتطاع
// (صفحة الطباعة): الدين باقٍ لكن العقد لم يعد نشطًا في دورة الاقتطاع.
function ContractStatusBadge({ status }: { status: Contract["status"] }) {
  const { t } = useTranslation();
  if (status === "active") return <Badge color="green">{t("contracts.statusActive")}</Badge>;
  if (status === "stopped") return <Badge color="amber">{t("contracts.statusStopped")}</Badge>;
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
    // متوقفة — أُوقف اقتطاعها برسالة توقيف الاقتطاع (نفس لون صفحة الاقتطاعات)
    stopped: "coral",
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
