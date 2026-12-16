// frontend/src/pages/CustomersPage.tsx
// YasFacilite — صفحة الزبائن (F2).
// CRUD كامل: بحث مؤجّل + DataTable + نافذة إنشاء/تعديل + تأكيد حذف + صلاحيات.
//
// ===== التدفق بعد تسجيل زبون جديد =====
//   1. حفظ الزبون (customers:create) → إغلاق نافذة الزبون.
//   2. فتح نافذة إنشاء عقد له مباشرة (CreateContractItemModal — مكوّن مشترك).
//      الخطوة اختيارية: الإغلاق/الإلغاء يعيد المستخدم للقائمة دون إنشاء عقد.
//   3. عند نجاح إنشاء البند → نافذة «طباعة نموذج الاقتطاع؟» بزرّي طباعة / تخطي.
//   4. «طباعة» → معاينة DEMANDE DE PRELEVEMENT داخل نافذة (PrelevementPrintModal)،
//      وwindow.print() يطبع النموذج وحده عبر #pf-print-portal.
//
// قنوات IPC:
//   - customers:search  → قراءة (Paginated<Customer>)
//   - customers:create  → إنشاء
//   - customers:update  → تعديل
//   - customers:delete  → حذف soft — مع خيار deleteContracts من نافذة
//     الحذف («هل تريد حذف عقوده أيضًا؟»): عقود الزبون وبنوده وأقساطه
//     تُحذف معه اختياريًا داخل نفس transaction
//   - (غير مباشرة عبر المكوّنات المشتركة): contracts:createItem / products:search /
//     print:getPrelevementData
//
// الصلاحيات: customers.view (رؤية) / customers.create / customers.update / customers.delete
// + contracts.create (لفتح خطوة العقد تلقائيًا بعد التسجيل — إن غابت، يُعاد
//   المستخدم للقائمة كالسابق).
// المالك يرى كل شيء (useCan يعود true دائمًا للـ owner).

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { Users, Plus, Pencil, Trash2, Search, User, Phone, MapPin, Printer } from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import { CreateContractItemModal } from "../components/contracts/CreateContractItemModal";
import { PrelevementPrintModal } from "../components/print/PrelevementPrintModal";
import {
  Button,
  Input,
  Label,
  FieldError,
  Textarea,
  DataTable,
  Modal,
  Badge,
  type Column,
} from "../components/ui";
import {
  useIpcQuery,
  useIpcMutation,
  invalidateIpcQueryPrefix,
  useDebounce,
  useCan,
} from "../hooks";
import { ipcClient } from "../lib/ipcClient";
import { ipcErrorMessage } from "../lib/translateError";
import { formatDate } from "../lib/format";
import type { Customer, ContractItem } from "../types";

// ============================================================
// Constants
// ============================================================
const PAGE_SIZE = 10;
const SEARCH_CACHE_PREFIX = "customers:search";
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// Form schema — مطابق لـ backend createCustomerSchema + id للتعديل
// ============================================================
const customerSchema = z.object({
  firstName: z.string().trim().min(2, "validation.tooShort").max(50, "validation.tooLong"),
  lastName: z.string().trim().min(2, "validation.tooShort").max(50, "validation.tooLong"),
  ccp: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(10, "validation.ccpFormat")
    .regex(/^\d+$/, "validation.ccpFormat"),
  ccpKey: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(2, "validation.ccpKeyFormat")
    .regex(/^\d+$/, "validation.ccpKeyFormat"),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  address: z.string().trim().max(200).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});
type CustomerFormValues = z.infer<typeof customerSchema>;

// الخصائص التي يُرجعها الـ backend عند الإنشاء/التعديل — نستعملها لتعبئة النموذج في وضع التعديل.
interface CustomerFormState {
  mode: "create" | "edit";
  customer?: Customer; // مُعبّأ في وضع التعديل فقط
}

// ============================================================
// Page
// ============================================================
export function CustomersPage() {
  const { t } = useTranslation();

  // صلاحيات
  const canCreate = useCan("customers.create");
  const canUpdate = useCan("customers.update");
  const canDelete = useCan("customers.delete");
  // صلاحية إنشاء العقد — تتحكم في فتح خطوة العقد بعد تسجيل زبون جديد
  const canCreateContract = useCan("contracts.create");

  // البحث — state محلي + debounce
  // [إصلاح البحث بالمسافات] النص المُرسل للـ backend هو النص بعد الـ debounce
  // وبقصّ الفراغات الطرفية: كتابة مسافة (أو مسافات فقط) لا تغيّر القيمة،
  // فلا يُطلق بحث فاشل ولا يُلوّث كاش الاستعلامات، والواجهة مطابقة للـ backend
  // الذي يطبّع النص أيضًا (trim + دمج الفراغات الداخلية).
  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedRawQuery, isDebouncing } = useDebounce(
    searchInput,
    SEARCH_DEBOUNCE_MS
  );
  const debouncedQuery = debouncedRawQuery.trim();
  const [page, setPage] = useState(1);

  // إعادة الترقيم للصفحة 1 عند تغيير نص البحث
  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  // query — يُعاد جلبه عند تغيير الـ debounce أو الصفحة
  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "customers:search",
    { query: debouncedQuery, page, pageSize: PAGE_SIZE },
    { cacheKey: `${SEARCH_CACHE_PREFIX}:${debouncedQuery}:${page}` }
  );

  // mutations
  const createMutation = useIpcMutation("customers:create", {
    onSuccess: (created) => {
      toast.success(t("customers.created"));
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      // تحديث القائمة المعروضة فورًا (الـ invalidation وحده لا يعيد جلب
      // الـ query المثبّتة — نطلب refetch صريحًا)
      refetch();
      closeModal();
      // ===== تتابع التدفق: فتح إنشاء عقد للزبون الجديد مباشرة =====
      // الخطوة اختيارية — إغلاق النافذة يعيد المستخدم للقائمة.
      if (created && canCreateContract) {
        setContractCustomer(created);
      }
    },
    onError: (err) => {
      // err يحوي رسالة backend (مثل "زبون بنفس CCP موجود بالفعل" أو مفتاح validation)
      toast.error(translateError(err, t));
    },
  });

  const updateMutation = useIpcMutation("customers:update", {
    onSuccess: () => {
      toast.success(t("customers.updated"));
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      refetch();
      closeModal();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // حذف الزبون — مع خيار «حذف عقوده أيضًا» من نافذة الحذف.
  // عند حذف عقود: أرقام شاشة الاقتطاعات وكل التقارير تتغيّر — نلغي
  // كاشاتها فورًا (بدل انتظار انتهاء staleTime) حتى تبقى كل الشاشات
  // متسقة مع الحذف.
  const deleteMutation = useIpcMutation("customers:delete", {
    onSuccess: (res) => {
      if (res.contractsDeleted > 0) {
        toast.success(t("customers.deletedWithContracts"));
        invalidateIpcQueryPrefix("contracts:");
        invalidateIpcQueryPrefix("contractItems:");
        invalidateIpcQueryPrefix("debits:");
        invalidateIpcQueryPrefix("reports:");
      } else {
        toast.success(t("customers.deleted"));
      }
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      refetch();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // نموذج الإنشاء/التعديل
  const [formState, setFormState] = useState<CustomerFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  // خيار حذف العقود في نافذة حذف الزبون — "keep" افتراضيًا عند كل فتح
  const [deleteChoice, setDeleteChoice] = useState<"keep" | "withContracts">("keep");

  // ===== حالة تدفق ما بعد التسجيل: عقد → طباعة (اختياري) =====
  // contractCustomer: الزبون المُنشأ حديثًا — تُفتح له نافذة إنشاء عقد فورًا.
  const [contractCustomer, setContractCustomer] = useState<Customer | null>(null);
  // printPromptItem: بند العقد المُنشأ — تُعرض نافذة «طباعة النموذج؟».
  const [printPromptItem, setPrintPromptItem] = useState<ContractItem | null>(null);
  // printPreviewItem: البند الجاهز لمعاينة/طباعة النموذج فعليًا.
  const [printPreviewItem, setPrintPreviewItem] = useState<ContractItem | null>(null);

  const isModalOpen = formState !== null;
  const isSubmitting = createMutation.isLoading || updateMutation.isLoading;

  function openCreate() {
    setFormState({ mode: "create" });
  }
  function openEdit(customer: Customer) {
    setFormState({ mode: "edit", customer });
  }
  function closeModal() {
    setFormState(null);
  }

  // ===== معالجات التدفق =====

  // نجاح إنشاء البند من نافذة العقد: نظّف الكاش، أغلق نافذة العقد،
  // ثم اعرض سؤال الطباعة (الخطوة 3).
  function handleContractCreated(item: ContractItem) {
    if (!contractCustomer) return;
    // إبطال كاش عقود هذا الزبون — تُجلب من جديد عند زيارة صفحة العقود
    invalidateIpcQueryPrefix(`contracts:getByCustomer:${contractCustomer.id}`);
    setContractCustomer(null);
    setPrintPromptItem(item);
  }

  // «طباعة» من نافذة السؤال: أغلق السؤال وافتح معاينة النموذج.
  function handlePrintNow() {
    if (!printPromptItem) return;
    setPrintPreviewItem(printPromptItem);
    setPrintPromptItem(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("customers.title")}
        description={t("customers.search")}
        icon={<Users className="h-5 w-5" />}
        actions={
          canCreate ? (
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              {t("customers.new")}
            </Button>
          ) : undefined
        }
      />

      {/* شريط البحث */}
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

      {/* الجدول */}
      <DataTable<Customer>
        columns={buildColumns(t)}
        rows={data?.items ?? []}
        rowKey={(c) => c.id}
        isLoading={isLoading}
        loadingRows={PAGE_SIZE}
        emptyTitle={t("customers.noCustomers")}
        emptyDescription={
          searchInput.trim() ? t("common.noResults") : t("customers.noCustomers")
        }
        emptyIcon={<Users className="h-8 w-8" />}
        pagination={
          data
            ? {
                page,
                pageSize: PAGE_SIZE,
                total: data.total,
                totalPages: data.totalPages,
                onPageChange: setPage,
              }
            : undefined
        }
        rowActions={(c) => (
          <div className="flex items-center justify-end gap-1">
            {canUpdate && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => openEdit(c)}
              >
                {t("common.edit")}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setDeleteChoice("keep");
                  setDeleteTarget(c);
                }}
              >
                {t("common.delete")}
              </Button>
            )}
          </div>
        )}
      />

      {/* خطأ في الجلب (غير blocking — يظهر فوق الجدول) */}
      {error && (
        <p className="text-sm text-[var(--color-danger-600)]">
          {ipcErrorMessage(error, t)}
        </p>
      )}

      {/* نافذة الإنشاء/التعديل */}
      {isModalOpen && (
        <CustomerFormModal
          formState={formState}
          isSubmitting={isSubmitting}
          onClose={closeModal}
          onSubmit={async (values) => {
            if (formState.mode === "create") {
              await createMutation.mutateAsync(cleanFormValues(values));
            } else if (formState.mode === "edit" && formState.customer) {
              await updateMutation.mutateAsync({
                id: formState.customer.id,
                ...cleanFormValues(values),
              });
            }
          }}
        />
      )}

      {/* نافذة الحذف — تسأل المستخدم: هل تريد حذف عقوده أيضًا؟ */}
      {deleteTarget && (
        <CustomerDeleteModal
          customer={deleteTarget}
          choice={deleteChoice}
          onChoiceChange={setDeleteChoice}
          isLoading={deleteMutation.isLoading}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            await deleteMutation.mutateAsync({
              id: deleteTarget.id,
              deleteContracts: deleteChoice === "withContracts",
            });
          }}
        />
      )}

      {/* ===== الخطوة 2: إنشاء عقد للزبون المُنشأ حديثًا (اختيارية — يمكن تخطيها) ===== */}
      {contractCustomer && (
        <CreateContractItemModal
          customer={contractCustomer}
          onClose={() => setContractCustomer(null)}
          onSuccess={handleContractCreated}
        />
      )}

      {/* ===== الخطوة 3: «طباعة نموذج الاقتطاع؟» (اختيارية) ===== */}
      {printPromptItem && (
        <Modal
          open
          onClose={() => setPrintPromptItem(null)}
          size="lg"
          title={t("contracts.created")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPrintPromptItem(null)}>
                {t("common.skip")}
              </Button>
              <Button leftIcon={<Printer className="h-4 w-4" />} onClick={handlePrintNow}>
                {t("print.print")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="blue" className="font-mono">
                {printPromptItem.reference}
              </Badge>
              <span className="truncate text-sm text-[var(--text-secondary)]">
                {printPromptItem.productNameSnapshot}
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              {t("print.printPromptQuestion")}
            </p>
          </div>
        </Modal>
      )}

      {/* ===== الخطوة 4: معاينة/طباعة نموذج DEMANDE DE PRELEVEMENT ===== */}
      {printPreviewItem && (
        <PrelevementPrintModal
          contractItemId={printPreviewItem.id}
          onClose={() => setPrintPreviewItem(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// الأعمدة
// ============================================================
function buildColumns(
  t: ReturnType<typeof useTranslation>["t"]
): Column<Customer>[] {
  return [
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
              <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Phone className="h-3 w-3" />
                {c.phone}
              </p>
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
    {
      key: "address",
      header: t("common.address"),
      render: (c) =>
        c.address ? (
          <span className="flex items-center gap-1 text-sm text-[var(--text-muted)]">
            <MapPin className="h-3.5 w-3.5" />
            <span className="max-w-[200px] truncate">{c.address}</span>
          </span>
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: "active",
      header: t("common.status"),
      sortValue: (c) => (c.isActive ? 1 : 0),
      render: (c) =>
        c.isActive ? (
          <Badge color="green">{t("common.active")}</Badge>
        ) : (
          <Badge color="red">{t("common.inactive")}</Badge>
        ),
    },
    {
      key: "createdAt",
      header: t("common.date"),
      sortValue: (c) => c.createdAt,
      render: (c) => (
        <span className="text-sm text-[var(--text-muted)]">
          {formatDate(c.createdAt)}
        </span>
      ),
    },
  ];
}

// ============================================================
// النموذج — Modal مع react-hook-form
// ============================================================
interface CustomerFormModalProps {
  formState: CustomerFormState;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: CustomerFormValues) => Promise<void>;
}

function CustomerFormModal({
  formState,
  isSubmitting,
  onClose,
  onSubmit,
}: CustomerFormModalProps) {
  const { t } = useTranslation();
  const isEdit = formState.mode === "edit";
  const existing = formState.customer;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      firstName: existing?.firstName ?? "",
      lastName: existing?.lastName ?? "",
      ccp: existing?.ccp ?? "",
      ccpKey: existing?.ccpKey ?? "",
      phone: existing?.phone ?? "",
      address: existing?.address ?? "",
      notes: existing?.notes ?? "",
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isEdit ? t("customers.edit") : t("customers.new")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="customer-form"
            isLoading={isSubmitting}
            disabled={isSubmitting}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="customer-form"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label required>{t("customers.firstName")}</Label>
            <Input
              hasError={!!errors.firstName}
              placeholder={t("customers.firstName")}
              {...register("firstName")}
            />
            <FieldError
              error={errors.firstName ? t(errors.firstName.message as never) : null}
            />
          </div>
          <div>
            <Label required>{t("customers.lastName")}</Label>
            <Input
              hasError={!!errors.lastName}
              placeholder={t("customers.lastName")}
              {...register("lastName")}
            />
            <FieldError
              error={errors.lastName ? t(errors.lastName.message as never) : null}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label required>{t("customers.ccp")}</Label>
            <Input
              hasError={!!errors.ccp}
              placeholder="0001234567"
              inputMode="numeric"
              maxLength={10}
              {...register("ccp")}
            />
            <FieldError
              error={errors.ccp ? t(errors.ccp.message as never) : null}
            />
          </div>
          <div>
            <Label required>{t("customers.ccpKey")}</Label>
            <Input
              hasError={!!errors.ccpKey}
              placeholder="74"
              inputMode="numeric"
              maxLength={2}
              {...register("ccpKey")}
            />
            <FieldError
              error={errors.ccpKey ? t(errors.ccpKey.message as never) : null}
            />
          </div>
        </div>

        <div>
          <Label>{t("common.phone")}</Label>
          <Input
            hasError={!!errors.phone}
            placeholder="0xxxxxxxxx"
            inputMode="tel"
            maxLength={20}
            leftIcon={<Phone className="h-4 w-4" />}
            {...register("phone")}
          />
          <FieldError
            error={errors.phone ? t(errors.phone.message as never) : null}
          />
        </div>

        <div>
          <Label>{t("common.address")}</Label>
          <Input
            hasError={!!errors.address}
            placeholder={t("common.address")}
            maxLength={200}
            leftIcon={<MapPin className="h-4 w-4" />}
            {...register("address")}
          />
          <FieldError
            error={errors.address ? t(errors.address.message as never) : null}
          />
        </div>

        <div>
          <Label>{t("common.notes")}</Label>
          <Textarea
            hasError={!!errors.notes}
            rows={3}
            placeholder={t("common.notes")}
            maxLength={500}
            {...register("notes")}
          />
          <FieldError
            error={errors.notes ? t(errors.notes.message as never) : null}
          />
        </div>
      </form>
    </Modal>
  );
}

// ============================================================
// نافذة حذف الزبون — تسأل: هل تريد حذف عقوده أيضًا؟
// ============================================================
// خياران واضحان بدل تأكيد عمياء:
//   «الإبقاء على عقوده» (الافتراضي) — الزبون يُحذف وعقود تبقى كسجلات تاريخية.
//   «حذف عقوده أيضًا» — كل عقوده وبنوده وأقساطه تختفي من القوائم والتقارير.
// زر التأكيد يتغيّر حسب الاختيار (حذف الزبون فقط / حذف الزبون وعقوده).
interface CustomerDeleteModalProps {
  customer: Customer;
  choice: "keep" | "withContracts";
  onChoiceChange: (c: "keep" | "withContracts") => void;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function CustomerDeleteModal({
  customer,
  choice,
  onChoiceChange,
  isLoading,
  onClose,
  onConfirm,
}: CustomerDeleteModalProps) {
  const { t } = useTranslation();

  const options: {
    value: "keep" | "withContracts";
    title: string;
    hint: string;
  }[] = [
    {
      value: "keep",
      title: t("customers.deleteKeepContracts"),
      hint: t("customers.deleteKeepContractsHint"),
    },
    {
      value: "withContracts",
      title: t("customers.deleteWithContracts"),
      hint: t("customers.deleteWithContractsHint"),
    },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t("customers.deleteConfirm")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            isLoading={isLoading}
            disabled={isLoading}
            onClick={onConfirm}
          >
            {choice === "withContracts"
              ? t("customers.deleteBoth")
              : t("customers.deleteOnly")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">
            {customer.firstName} {customer.lastName}
          </span>
          {" — "}
          {t("customers.deleteContractsQuestion")}
        </p>

        <div className="space-y-2">
          {options.map((opt) => {
            const active = choice === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChoiceChange(opt.value)}
                className={
                  "w-full rounded-xl border p-3 text-start transition-all " +
                  (active
                    ? "border-[var(--color-danger-500)] bg-[var(--color-danger-50)]"
                    : "border-[var(--glass-border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]")
                }
              >
                <span className="flex items-center gap-2">
                  <span
                    className={
                      "h-3.5 w-3.5 shrink-0 rounded-full border-2 " +
                      (active
                        ? "border-[var(--color-danger-500)] bg-[var(--color-danger-500)]"
                        : "border-[var(--text-muted)] bg-transparent")
                    }
                  />
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {opt.title}
                  </span>
                </span>
                <span className="mt-1 block ps-6 text-xs text-[var(--text-muted)]">
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// Helpers
// ============================================================

// يحوّل السلاسل الفارغة إلى undefined لتطابق schema الـ backend (optional)
function cleanFormValues(v: CustomerFormValues): Omit<CustomerFormValues, never> {
  return {
    ...v,
    phone: v.phone ? v.phone : undefined,
    address: v.address ? v.address : undefined,
    notes: v.notes ? v.notes : undefined,
  };
}

// يترجم رسالة الخطأ القادمة من الـ backend.
// الـ backend يُرجع إمّا مفتاح validation (مثل "validation.required") أو رسالة عربية مباشرة
// (مثل "زبون بنفس CCP موجود بالفعل"). نحاول t() ثم نسقط للرسالة الأصلية.
function translateError(err: string, t: ReturnType<typeof useTranslation>["t"]): string {
  if (!err) return t("errors.unknown");
  // مفاتيح validation تأتي كـ "validation.xxx"
  if (err.startsWith("validation.")) {
    return t(err as never) ?? err;
  }
  // رسائل عربية مباشرة من الـ backend (BusinessRuleError) — نُظهرها كما هي
  return err;
}
