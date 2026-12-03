// frontend/src/pages/ProductsPage.tsx
// YasFacilite — صفحة الأجهزة (F2).
// CRUD كامل: بحث مؤجّل + DataTable + نافذة إنشاء/تعديل + تأكيد حذف + صلاحيات.
//
// قنوات IPC:
//   - products:search  → قراءة (Paginated<Product>)
//   - products:create  → إنشاء
//   - products:update  → تعديل
//   - products:delete  → حذف soft
//
// الصلاحيات: products.view (رؤية) / products.create / products.update / products.delete
// ملاحظة أمنية: سعر التكلفة (costPrice) يُخفى عن الـ cashier افتراضيًا.
//   يظهر فقط لمن يملك reports.costView (المالك يراه دائمًا عبر useCan).

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import {
  Refrigerator,
  Plus,
  Pencil,
  Trash2,
  Search,
  Tag,
  Barcode,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import {
  Button,
  Input,
  Label,
  FieldError,
  Textarea,
  DataTable,
  Modal,
  ConfirmDialog,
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
import { formatDzd } from "../lib/format";
import { ipcErrorMessage } from "../lib/translateError";
import type { Product } from "../types";

// ============================================================
// Constants
// ============================================================
const PAGE_SIZE = 10;
const SEARCH_CACHE_PREFIX = "products:search";
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// Form schema — مطابق لـ backend createProductSchema
// ============================================================
// الأرقام تُحوّل عبر react-hook-form's valueAsNumber (register option)،
// لا عبر zod transform — لتجنّب تضارب الأنواع بين zodResolver وFieldValues.
const productSchema = z.object({
  name: z.string().trim().min(2, "validation.tooShort").max(100, "validation.tooLong"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  costPrice: z
    .number()
    .min(0, "validation.positive")
    .optional(),
  suggestedPrice: z
    .number()
    .min(0, "validation.positive")
    .optional(),
  category: z.string().trim().max(50).optional().or(z.literal("")),
  serialNumber: z.string().trim().max(50).optional().or(z.literal("")),
});
type ProductFormValues = z.infer<typeof productSchema>;

interface ProductFormState {
  mode: "create" | "edit";
  product?: Product;
}

// ============================================================
// Page
// ============================================================
export function ProductsPage() {
  const { t } = useTranslation();

  // صلاحيات
  const canCreate = useCan("products.create");
  const canUpdate = useCan("products.update");
  const canDelete = useCan("products.delete");
  // سعر التكلفة حسّاس — يظهر فقط لمن يملك reports.costView (المالك دائمًا)
  const canViewCost = useCan("reports.costView");

  // البحث
  // [إصلاح البحث بالمسافات] النص المُرسل للـ backend هو النص بعد الـ debounce
  // وقصّ الفراغات الطرفية: كتابة مسافة (أو مسافات فقط) لا تغيّر القيمة،
  // فلا يُطلق بحث فاشل ولا يُلوّث كاش الاستعلامات، والواجهة مطابقة للـ backend
  // الذي يطبّع النص أيضًا (trim + دمج الفراغات الداخلية).
  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedRawQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const debouncedQuery = debouncedRawQuery.trim();
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "products:search",
    { query: debouncedQuery, page, pageSize: PAGE_SIZE },
    { cacheKey: `${SEARCH_CACHE_PREFIX}:${debouncedQuery}:${page}` }
  );

  // mutations
  const createMutation = useIpcMutation("products:create", {
    onSuccess: () => {
      toast.success(t("products.created"));
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      closeModal();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const updateMutation = useIpcMutation("products:update", {
    onSuccess: () => {
      toast.success(t("products.updated"));
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      closeModal();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  const deleteMutation = useIpcMutation("products:delete", {
    onSuccess: () => {
      toast.success(t("products.deleted"));
      invalidateIpcQueryPrefix(SEARCH_CACHE_PREFIX);
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // نموذج
  const [formState, setFormState] = useState<ProductFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const isModalOpen = formState !== null;
  const isSubmitting = createMutation.isLoading || updateMutation.isLoading;

  function openCreate() {
    setFormState({ mode: "create" });
  }
  function openEdit(product: Product) {
    setFormState({ mode: "edit", product });
  }
  function closeModal() {
    setFormState(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("products.title")}
        description={t("products.search")}
        icon={<Refrigerator className="h-5 w-5" />}
        actions={
          canCreate ? (
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              {t("products.new")}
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
            placeholder={t("products.search")}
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
      <DataTable<Product>
        columns={buildColumns(t, canViewCost)}
        rows={data?.items ?? []}
        rowKey={(p) => p.id}
        isLoading={isLoading}
        loadingRows={PAGE_SIZE}
        emptyTitle={t("products.noProducts")}
        emptyDescription={
          searchInput.trim() ? t("common.noResults") : t("products.noProducts")
        }
        emptyIcon={<Refrigerator className="h-8 w-8" />}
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
        rowActions={(p) => (
          <div className="flex items-center justify-end gap-1">
            {canUpdate && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => openEdit(p)}
              >
                {t("common.edit")}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => setDeleteTarget(p)}
              >
                {t("common.delete")}
              </Button>
            )}
          </div>
        )}
      />

      {error && (
        <p className="text-sm text-[var(--color-danger-600)]">
          {ipcErrorMessage(error, t)}
        </p>
      )}

      {/* نافذة الإنشاء/التعديل */}
      {isModalOpen && (
        <ProductFormModal
          formState={formState}
          canViewCost={canViewCost}
          isSubmitting={isSubmitting}
          onClose={closeModal}
          onSubmit={async (values) => {
            if (formState.mode === "create") {
              await createMutation.mutateAsync(cleanFormValues(values));
            } else if (formState.mode === "edit" && formState.product) {
              await updateMutation.mutateAsync({
                id: formState.product.id,
                ...cleanFormValues(values),
              });
            }
          }}
        />
      )}

      {/* تأكيد الحذف */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={t("products.deleteConfirm")}
        description={deleteTarget?.name}
        confirmLabel={t("common.delete")}
        variant="danger"
        isLoading={deleteMutation.isLoading}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteMutation.mutateAsync({ id: deleteTarget.id });
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================
// الأعمدة
// ============================================================
function buildColumns(
  t: ReturnType<typeof useTranslation>["t"],
  canViewCost: boolean
): Column<Product>[] {
  return [
    {
      key: "name",
      header: t("products.name"),
      sortValue: (p) => p.name,
      render: (p) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent-100)] text-[var(--color-accent-700)]">
            <Refrigerator className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {p.name}
            </p>
            {p.serialNumber && (
              <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Barcode className="h-3 w-3" />
                {p.serialNumber}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: t("products.category"),
      sortValue: (p) => p.category ?? "",
      render: (p) =>
        p.category ? (
          <Badge color="blue">
            <span className="flex items-center gap-1">
              <Tag className="h-3 w-3" />
              {p.category}
            </span>
          </Badge>
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    // سعر التكلفة — مخفي عن الـ cashier
    ...(canViewCost
      ? [
          {
            key: "costPrice",
            header: t("products.costPrice"),
            sortValue: (p: Product) => p.costPrice ?? 0,
            align: "end" as const,
            render: (p: Product) => (
              <span className="text-sm text-[var(--text-muted)]">
                {p.costPrice != null ? formatDzd(p.costPrice) : "—"}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "suggestedPrice",
      header: t("products.suggestedPrice"),
      sortValue: (p) => p.suggestedPrice ?? 0,
      align: "end",
      render: (p) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {p.suggestedPrice != null ? formatDzd(p.suggestedPrice) : "—"}
        </span>
      ),
    },
    {
      key: "active",
      header: t("common.status"),
      sortValue: (p) => (p.isActive ? 1 : 0),
      render: (p) =>
        p.isActive ? (
          <Badge color="green">{t("common.active")}</Badge>
        ) : (
          <Badge color="red">{t("common.inactive")}</Badge>
        ),
    },
  ];
}

// ============================================================
// النموذج
// ============================================================
interface ProductFormModalProps {
  formState: ProductFormState;
  canViewCost: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<void>;
}

function ProductFormModal({
  formState,
  canViewCost,
  isSubmitting,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const { t } = useTranslation();
  const isEdit = formState.mode === "edit";
  const existing = formState.product;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: existing?.name ?? "",
      description: existing?.description ?? "",
      costPrice: existing?.costPrice ?? undefined,
      suggestedPrice: existing?.suggestedPrice ?? undefined,
      category: existing?.category ?? "",
      serialNumber: existing?.serialNumber ?? "",
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isEdit ? t("products.edit") : t("products.new")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="product-form"
            isLoading={isSubmitting}
            disabled={isSubmitting}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="product-form"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <div>
          <Label required>{t("products.name")}</Label>
          <Input
            hasError={!!errors.name}
            placeholder={t("products.name")}
            maxLength={100}
            leftIcon={<Refrigerator className="h-4 w-4" />}
            {...register("name")}
          />
          <FieldError
            error={errors.name ? t(errors.name.message as never) : null}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>{t("products.category")}</Label>
            <Input
              hasError={!!errors.category}
              placeholder={t("products.category")}
              maxLength={50}
              leftIcon={<Tag className="h-4 w-4" />}
              {...register("category")}
            />
            <FieldError
              error={errors.category ? t(errors.category.message as never) : null}
            />
          </div>
          <div>
            <Label>{t("products.serialNumber")}</Label>
            <Input
              hasError={!!errors.serialNumber}
              placeholder={t("products.serialNumber")}
              maxLength={50}
              leftIcon={<Barcode className="h-4 w-4" />}
              {...register("serialNumber")}
            />
            <FieldError
              error={
                errors.serialNumber
                  ? t(errors.serialNumber.message as never)
                  : null
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* سعر التكلفة — مخفي عن الـ cashier */}
          {canViewCost && (
            <div>
              <Label>{t("products.costPrice")}</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                hasError={!!errors.costPrice}
                placeholder="0.00"
                {...register("costPrice", { valueAsNumber: true })}
              />
              <FieldError
                error={
                  errors.costPrice ? t(errors.costPrice.message as never) : null
                }
              />
            </div>
          )}
          <div>
            <Label>{t("products.suggestedPrice")}</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              hasError={!!errors.suggestedPrice}
              placeholder="0.00"
              {...register("suggestedPrice", { valueAsNumber: true })}
            />
            <FieldError
              error={
                errors.suggestedPrice
                  ? t(errors.suggestedPrice.message as never)
                  : null
              }
            />
          </div>
        </div>

        <div>
          <Label>{t("common.description")}</Label>
          <Textarea
            hasError={!!errors.description}
            rows={3}
            placeholder={t("common.description")}
            maxLength={500}
            {...register("description")}
          />
          <FieldError
            error={
              errors.description ? t(errors.description.message as never) : null
            }
          />
        </div>
      </form>
    </Modal>
  );
}

// ============================================================
// Helpers
// ============================================================
function cleanFormValues(v: ProductFormValues): Omit<ProductFormValues, never> {
  return {
    ...v,
    description: v.description ? v.description : undefined,
    costPrice: v.costPrice ?? undefined,
    suggestedPrice: v.suggestedPrice ?? undefined,
    category: v.category ? v.category : undefined,
    serialNumber: v.serialNumber ? v.serialNumber : undefined,
  };
}

function translateError(
  err: string,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  if (!err) return t("errors.unknown");
  if (err.startsWith("validation.")) {
    return t(err as never) ?? err;
  }
  return err;
}
