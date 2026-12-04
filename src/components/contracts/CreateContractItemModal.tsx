import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import { Search, CalendarClock } from "lucide-react";

import {
  Button,
  Input,
  Label,
  FieldError,
  Textarea,
  Modal,
  Card,
  CardHeader,
  CardContent,
  EmptyState,
} from "../ui";
import {
  useIpcQuery,
  useIpcMutation,
  useDebounce,
  useCan,
} from "../../hooks";
import { formatDzd } from "../../lib/format";
import {
  fromIso,
  toDisplay,
  todayIso,
  computeDFin,
  generateDueDates,
  getMonthYear,
} from "../../lib/date";
import { CategorySelect } from "./CategorySelect";
import type {
  Customer,
  ContractItem,
  Product,
  CategoryResult,
} from "../../types";

// ============================================================
// Constants
// ============================================================
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// نموذج إنشاء بند — مطابق لـ createContractItemSchema في الـ backend
// ملاحظة: المنتج يُدار خارج react-hook-form (selectedProductId +
// productSearch) لأنه إما اختيار من الكتالوج أو اسم مكتوب حرًا —
// والتحقق "أحدهما موجود" يتم في زر الحفظ المعطّل عند الفراغ + الـ backend.
// ============================================================
const contractItemSchema = z.object({
  customerId: z.number().int().positive("contracts.customer"),
  // فئة الاقتطاع — اختيارية (null = حساب المحل) — تُدار خارج النموذج
  sellingPrice: z.number().positive("validation.positive"),
  amount: z.number().positive("validation.positive"),
  nbrEcheance: z
    .number()
    .int()
    .min(1, "validation.positive")
    .max(120, "validation.tooLong"),
  ddebut: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date"),
  notes: z.string().max(500).optional().or(z.literal("")),
});
type ContractItemFormValues = z.infer<typeof contractItemSchema>;

// ============================================================
// المكوّن
// ============================================================
export interface CreateContractItemModalProps {
  customer: Customer;
  onClose: () => void;
  // تُستدعى بعد النجاح بالبند المُنشأ (يشمل reference).
  onSuccess: (item: ContractItem) => void;
}

export function CreateContractItemModal({
  customer,
  onClose,
  onSuccess,
}: CreateContractItemModalProps) {
  const { t } = useTranslation();
  const canViewCost = useCan("reports.costView");

  // فئة الاقتطاع المختارة (خارج react-hook-form)
  const [categoryId, setCategoryId] = useState<number | null>(null);

  // المنتج — الاسم المكتوب + الاختيار من الكتالوج (خارج react-hook-form):
  //   - اختيار اقتراح → productId يُرسل، والسعر المقترح يملأ حقل السعر
  //   - عدم الاختيار → productName يُرسل كما كُتب (بند بلا منتج مرتبط)
  const [productSearch, setProductSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<number | null>(
    null
  );

  // قائمة الفئات النشطة — تُجلب من قاعدة البيانات (سجّلها المستخدم
  // في التسجيل الأولي أو الإعدادات) لعرض وجهة الاستقطاع
  // (اسم الفئة + حسابها CCP).
  // نفس cacheKey ومدخل CategorySelect (activeOnly) — قائمة واحدة مشتركة
  // تتحدث فورًا عند إضافة/تعديل فئة من الإعدادات.
  const { data: categoriesData } = useIpcQuery(
    "categories:list",
    { activeOnly: true },
    { cacheKey: "categories:list:active" }
  );
  const allCategories = (categoriesData ?? []) as CategoryResult[];
  const selectedCategory = useMemo(
    () => allCategories.find((c) => c.id === categoryId) ?? null,
    [allCategories, categoryId]
  );

  // بحث المنتجات (اقتراحات الكتالوج أثناء الكتابة)
  const { debounced: debouncedProductQuery } = useDebounce(productSearch, SEARCH_DEBOUNCE_MS);
  const { data: productsData, isLoading: productsLoading } = useIpcQuery(
    "products:search",
    { query: debouncedProductQuery, page: 1, pageSize: 50 },
    { cacheKey: `contracts:prod-search:${debouncedProductQuery}` }
  );

  const createMutation = useIpcMutation("contracts:createItem", {
    onSuccess: (created) => {
      // [تشخيص] علامة إصدار خدمة العقود — يجب أن تظهر v3-free-product-name.
      // undefined = النسخة المشغّلة من contracts.service.ts قديمة.
      const sv = (created as { serviceVersion?: string } | null)?.serviceVersion;
      console.log(
        `[CreateContractItemModal] تم الحفظ — serviceVersion=${sv ?? "غير موجودة (باك-إند قديم!)"}`,
        { serviceVersion: sv, reference: created?.reference }
      );
      if (!sv) {
        toast.error(
          "الباك-إند قديم — استبدل contracts.service.ts و contracts.schema.ts بالنسخة المرسلة ثم أعد تشغيل التطبيق",
          { duration: 6000 }
        );
      }
      toast.success(t("contracts.created"));
      onSuccess(created);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      // [تشخيص] "Required" هي رسالة Zod الافتراضية لحقل إلزامي استلم
      // undefined — مع المنتج الحر (productId غير مُرسل) تعني حصرًا أن
      // contracts.schema.ts المشغّل لا يزال يطلب productId (النسخة القديمة).
      if (msg === "Required") {
        console.error(
          "[CreateContractItemModal] create error: الباك-إند رفض الطلب برسالة «Required» — contracts.schema.ts القديم لا يزال يطلب productId"
        );
        toast.error(
          "الباك-إند قديم: contracts.schema.ts لا يزال يطلب اختيار المنتج من الكتالوج — استبدله بالنسخة المرسلة (productId اختياري) وأعد تشغيل التطبيق",
          { duration: 6000 }
        );
      } else {
        toast.error(translateError(err, t));
      }
    },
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
      sellingPrice: 0,
      amount: 0,
      nbrEcheance: 1,
      ddebut: todayIso(),
      notes: "",
    },
  });

  // مراقبة القيم للمعاينة الحيّة
  const watchedValues = watch();
  const sellingPrice = Number(watchedValues.sellingPrice);
  const amount = Number(watchedValues.amount);
  const nbrEcheance = Number(watchedValues.nbrEcheance);
  const ddebut = watchedValues.ddebut;

  // المنتج المختار من الكتالوج (لعرض اسمه + سعره + تكلفته في المعاينة)
  const selectedProduct: Product | undefined = useMemo(
    () =>
      selectedProductId != null
        ? (productsData?.items ?? []).find((p) => p.id === selectedProductId)
        : undefined,
    [productsData, selectedProductId]
  );

  // اختيار منتج من الكتالوج — يملأ السعر المقترح إن كان حقل السعر فارغًا
  function handlePickProduct(p: Product) {
    setSelectedProductId(p.id);
    setProductSearch(p.name);
    if (sellingPrice === 0 && p.suggestedPrice != null) {
      setValue("sellingPrice", p.suggestedPrice);
    }
  }

  // الفئة تحدد حساب CCP المُوجَّه إليه الوصل فقط — تصنيف العقود
  // بالفئات المسجلة في قاعدة البيانات. لا يوم 10/30: تواريخ الأقساط
  // تتبع تاريخ أول اقتطاع (ddebut) في نفس يوم كل شهر.
  function handleCategoryChange(nextId: number | null) {
    setCategoryId(nextId);
  }

  // المنتج جاهز للإرسال؟ اختيار من الكتالوج أو اسم مكتوب — أحدهما يكفي
  const productReady =
    selectedProductId != null || productSearch.trim() !== "";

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
    // يوم الاقتطاع مشتق من ddebut — كل قسط في نفس يوم الشهر.
    // معامل jourPrel في المساعدتين يُستخدم لقاعدة فبراير فقط،
    // وdate-fns يقصّ فائض اليوم تلقائيًا (31 يناير → 28 فبراير).
    const jourPrelDay = ddebutDate.getDate() as 10 | 30;
    const dueDates = generateDueDates(ddebutDate, nbrEcheance, jourPrelDay);
    const dfin = computeDFin(ddebutDate, nbrEcheance, jourPrelDay);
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
  }, [ddebut, nbrEcheance, amount]);

  const dfinPreview = installmentsPreview.length > 0
    ? installmentsPreview[installmentsPreview.length - 1].dueDate
    : "—";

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
            disabled={createMutation.isLoading || !productReady}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        id="contract-item-form"
        onSubmit={handleSubmit((values) => {
          const trimmedName = productSearch.trim();
          createMutation.mutateAsync({
            customerId: customer.id,
            // المنتج: اختيار من الكتالوج → productId، أو اسم مكتوب حرًا
            // → productName (الباك-إند يقبل أحدهما — refine في schema)
            productId: selectedProductId ?? undefined,
            productName: selectedProductId == null ? trimmedName : undefined,
            categoryId,
            sellingPrice: values.sellingPrice,
            amount: values.amount,
            nbrEcheance: values.nbrEcheance,
            ddebut: values.ddebut,
            notes: values.notes ? values.notes : undefined,
            // as never: حتى تحديث CreateContractItemInput في types/ipc.ts
            // (productId?: number + productName?: string) — بعدها يمكن حذفه
          } as never);
        })}
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
      >
        {/* العمود الأيسر: الحقول */}
        <div className="space-y-4">
          {/* المنتج — حقل حر: اكتب الاسم فقط أو اختر من اقتراحات الكتالوج.
              الكتابة تعرض الاقتراحات؛ اختيار اقتراح يملأ السعر المقترح،
              وتعديل النص بعد الاختيار يلغيه ويعيد الاسم الحر. */}
          <div className="relative">
            <Label required>{t("contracts.product")}</Label>
            <Input
              value={productSearch}
              onChange={(e) => {
                setProductSearch(e.target.value);
                setSelectedProductId(null); // تعديل النص يلغي اختيار الكتالوج
              }}
              placeholder={t("products.search")}
              leftIcon={<Search className="h-4 w-4" />}
            />
            {/* اقتراحات الكتالوج — اختيارية: يمكن تجاهلها وإرسال الاسم كما كُتب */}
            {selectedProductId == null &&
              productSearch.trim() !== "" &&
              (productsData?.items.length ?? 0) > 0 && (
                <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-lg border border-[var(--border-light)] shadow-lg">
                  {(productsData?.items ?? []).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePickProduct(p)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate text-[var(--text-primary)]">
                        {p.name}
                      </span>
                      {p.suggestedPrice != null && (
                        <span className="shrink-0 font-mono text-xs text-[var(--text-muted)]">
                          {formatDzd(p.suggestedPrice)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            {productsLoading && productSearch.trim() !== "" && (
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t("common.loading")}
              </p>
            )}
            {/* شارة الاختيار من الكتالوج — مع إمكانية التراجع للاسم الحر */}
            {selectedProductId != null && selectedProduct && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-3 py-2 text-sm">
                <span className="truncate text-[var(--text-primary)]">
                  {selectedProduct.name}
                  {selectedProduct.suggestedPrice != null && (
                    <span className="mr-2 font-mono text-xs text-[var(--text-muted)]">
                      {formatDzd(selectedProduct.suggestedPrice)}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="shrink-0 text-xs text-[var(--color-danger-600)] hover:underline"
                  onClick={() => setSelectedProductId(null)}
                >
                  {t("common.cancel")}
                </button>
              </div>
            )}
            {/* لا منتج مطابق في الكتالوج — الاسم سيُسجَّل كما كُتب */}
            {!productsLoading &&
              selectedProductId == null &&
              productSearch.trim() !== "" &&
              (productsData?.items.length ?? 0) === 0 && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  لا يوجد منتج مطابق في الكتالوج — سيُسجَّل الاسم «
                  {productSearch.trim()}» كما كُتب دون ربط بمنتج.
                </p>
              )}
          </div>

          {/* ⭐ فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه الوصل */}
          <CategorySelect
            value={categoryId}
            onChange={handleCategoryChange}
          />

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

          {/* عدد الأقساط — تواريخها تتبع تاريخ أول اقتطاع (نفس يوم كل
              شهر). لا يوم 10/30: التصنيف بالفئات المسجلة في قاعدة البيانات. */}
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

          {/* ملخص المنتج — المختار من الكتالوج أو الاسم الحر المُسجَّل */}
          <div className="mt-3 rounded-lg border border-[var(--border-light)] bg-[var(--bg-hover)] p-3 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {t("contracts.product")}:
            </span>{" "}
            {selectedProduct
              ? selectedProduct.name
              : productSearch.trim()
                ? `« ${productSearch.trim()} » — إدخال يدوي`
                : "—"}
          </div>

          {/* وجهة الاستقطاع — وضوح فوري للمستخدم */}
          {selectedCategory && (
            <div className="mt-3 rounded-lg border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] p-3 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--color-primary-700)]">
                {t("contracts.categoryDestination")}:
              </span>{" "}
              {selectedCategory.name} — CCP{" "}
              <span className="font-mono" dir="ltr">
                {selectedCategory.ccpKey
                  ? `${selectedCategory.ccpAccount} / ${selectedCategory.ccpKey}`
                  : selectedCategory.ccpAccount}
              </span>
            </div>
          )}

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
// Helpers
// ============================================================

interface InstallmentPreviewItem {
  sortOrder: number;
  dueDate: string;
  month: number;
  year: number;
  amount: number;
  dfin: string;
}

// يترجم رسالة خطأ من الـ backend (مفاتيح validation أو رسائل عربية مباشرة)
// 🔧 يستخرج message من Error/unknown بأمان (كان يستقبل نصًا فقط)
function translateError(
  err: unknown,
  t: ReturnType<typeof useTranslation>["t"]
): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (!msg) return t("errors.unknown");
  if (msg.startsWith("validation.")) return t(msg as never) ?? msg;
  // مفاتيح مثل "contracts.customer" ترجع من الـ backend أحيانًا
  if (msg.startsWith("contracts.") || msg.startsWith("customers.") || msg.startsWith("products.") || msg.startsWith("categories.")) {
    return t(msg as never) ?? msg;
  }
  return msg;
}