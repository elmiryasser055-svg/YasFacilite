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
  Scissors,
  Undo2,
  Search,
  X,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import { categoryCcpLabel } from "../components/contracts/CategorySelect";
// نافذة ملخص استيراد RETOUR — مكون مستقل مع جدول الزبائن المقتطع منهم
import { RetourSummaryModal } from "../components/debits/RetourSummaryModal";
import {
  Button,
  Input,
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
  useDebounce,
} from "../hooks";
import { formatDzd, formatDate } from "../lib/format";
import type {
  CategoryResult,
  Installment,
  InstallmentStatus,
  RetourImportResult,
} from "../types";

// ============================================================
// Constants
// ============================================================
const PAGE_SIZE = 50;
// حالات الاقتطاع القابلة للضبط اليدوي والفلترة — بدون "split"
// (الأصل المقسّم يُدار حصريًا عبر split/unsplit ويُستبعد من القائمة
// server-side، فلا معنى لعرضه في الفلتر)
const STATUS_OPTIONS = [
  "pending",
  "deducted",
  "rejected",
  "opposition",
  "account_closed",
  "manual_paid",
] as const;
// قيمة فلتر الحالة — "all" = كل الحالات (لا تُرسل للـ backend)
type StatusFilter = (typeof STATUS_OPTIONS)[number] | "all";
// حدود التقسيم — مطابقة لـ splitInstallmentSchema في الـ backend
const MIN_PARTS = 2;
const MAX_PARTS = 10;

// أزرار فلتر حالة الاقتطاع — الكل + الحالات الأربع المطلوبة.
// لإضافة «معلق» أو «دفع يدوي» أضف سطرًا هنا فقط:
//   { value: "pending", labelKey: "debits.status.pending" },
//   { value: "manual_paid", labelKey: "debits.status.manual_paid" },
const STATUS_FILTER_BUTTONS: ReadonlyArray<{
  value: StatusFilter;
  labelKey: string;
}> = [
  { value: "all", labelKey: "debits.allStatuses" },
  { value: "deducted", labelKey: "debits.status.deducted" },
  { value: "rejected", labelKey: "debits.status.rejected" },
  { value: "opposition", labelKey: "debits.status.opposition" },
  { value: "account_closed", labelKey: "debits.status.account_closed" },
];

// علامة الإصدار المتوقعة من debits.service.ts — إن غابت أو اختلفت القيمة
// المعادة في نتيجة getMonthly فالنسخة المشغّلة قديمة ولا تدعم فلتر
// الحالة/الفئة ولا البحث ولا الإحصائيات الكاملة، ويظهر تحذير أصفر على الشاشة تلقائيًا.
const EXPECTED_SERVICE_VERSION = "v4-search-stats";

// ============================================================
// Page — DebitsPage
// ============================================================
export function DebitsPage() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.dir() === "rtl";

  // صلاحيات
  const canExport = useCan("debits.exportBalayage");
  const canImport = useCan("debits.importRetour");
  // تقسيم/إلغاء تقسيم الأقساط — المالك دائمًا، ولغيره بمنح صريح
  const canSplit = useCan("debits.split");

  // فلترة الشهر/السنة/الفئة/الحالة — قيم افتراضية: الشهر الحالي + كل الفئات + كل الحالات
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [month, setMonth] = useState<number>(currentMonth);
  const [year, setYear] = useState<number>(currentYear);
  // فلتر الفئة — الفئات تُجلب من قاعدة البيانات: 0 = كل الفئات
  const [categoryFilter, setCategoryFilter] = useState<number>(0);
  // فلتر حالة الاقتطاع — "all" = كل الحالات
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  // بحث بالاسم أو حساب CCP — نص الإدخال الفوري + نسخة مؤجلة (300ms)
  // حتى لا يُرسل طلب IPC عند كل ضغطة مفتاح
  const [searchInput, setSearchInput] = useState<string>("");
  const { debounced: debouncedSearch } = useDebounce(searchInput.trim(), 300);
  const [page, setPage] = useState(1);

  // إعادة الترقيم عند تغيير الفلترة
  useEffect(() => {
    setPage(1);
  }, [month, year, categoryFilter, statusFilter, debouncedSearch]);

  // مفتاح الكاش يتضمن كل الفلترة + البحث المؤجل
  const searchParam = debouncedSearch || undefined;
  const cacheKey = `debits:getMonthly:${year}:${month}:${categoryFilter}:${statusFilter}:${searchParam ?? ""}:${page}`;

  const { data, isLoading, isFetching, error, refetch } = useIpcQuery(
    "debits:getMonthly",
    {
      month,
      year,
      categoryId: categoryFilter > 0 ? categoryFilter : undefined,
      // فلتر الحالة — يُرسل فقط عند اختيار حالة بعينها
      status: statusFilter === "all" ? undefined : statusFilter,
      // البحث — يُرسل فقط عند وجود نص فعلي
      search: searchParam,
      page,
      pageSize: PAGE_SIZE,
    },
    { cacheKey }
  );

  // [تشخيص الفلترة] يطبع الطلب المُرسل بالضبط في كونسول الواجهة (DevTools).
  // عند الضغط على «مرفوض» مثلًا يجب أن يظهر فيه "status":"rejected":
  //  - بلا سطر إطلاقًا عند الضغط → مشكلة في هوك الكاش useIpcQuery
  //  - السطر يظهر لكن status: undefined → مشكلة في الواجهة
  //  - السطر يظهر بـ status صحيح لكن طرفية الباك-إند تُظهر status=ALL →
  //    الباك-إند قديم (debits.schema.ts / debits.service.ts لم يُستبدلا)
  useEffect(() => {
    console.log(
      "[DebitsPage] debits:getMonthly ←",
      JSON.stringify({
        month,
        year,
        categoryId: categoryFilter > 0 ? categoryFilter : undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        search: searchParam,
        page,
        pageSize: PAGE_SIZE,
      })
    );
  }, [month, year, categoryFilter, statusFilter, searchParam, page]);

  // شبكة أمان: عند تفعيل فلتر الحالة نصفي الصفوف على الواجهة أيضًا.
  // إذا كان الباك-إند يفلتر فعلًا → لا أثر (كل الصفوف مطابقة)؛ وإن كان
  // يتجاهل الفلتر (schema قديم يسقط الحقل) → تظهر القائمة صحيحة رغم ذلك
  // مع تحذير أحمر يحدد الملف المسبب.
  const items = useMemo(() => {
    const raw = data?.items ?? [];
    if (statusFilter === "all") return raw;
    return raw.filter((i) => i.status === statusFilter);
  }, [data, statusFilter]);

  // [تشخيص الفلترة] إصدار الخدمة المعاد من الباك-إند — إن غاب أو اختلفت
  // قيمته عن EXPECTED_SERVICE_VERSION فنسخة debits.service.ts / debits.schema.ts
  // المشغّلة قديمة (لم تُنسخ أو التطبيق لم يُعاد تشغيله) ويظهر تحذير أصفر.
  const serviceVersion = (data as any)?.serviceVersion as string | undefined;
  const backendStale =
    data != null && serviceVersion !== EXPECTED_SERVICE_VERSION;

  // [تشخيص الفلترة] كشف تجاهل الباك-إند للفلتر: طلبنا حالة محددة لكن
  // وصلتنا صفوف بحالات أخرى بينما الإصدار صحيح → حقل status يُسقط قبل
  // الخدمة، والسبب debits.schema.ts القديم (استُبدل service.ts دون schema.ts
  // أو التطبيق لم يُعاد تشغيله بعد الاستبدال).
  const serverIgnoringStatus = useMemo(() => {
    if (statusFilter === "all" || data == null) return false;
    return (data.items ?? []).some((i) => i.status !== statusFilter);
  }, [data, statusFilter]);

  // فئات الاقتطاع — تُجلب من قاعدة البيانات (سجّلها المستخدم في
  // التسجيل الأولي أو الإعدادات). لكل فئة حساب CCP خاص يستقبل
  // اقتطاعات بنودها — نعرضها أسفل الفلترة للتذكير بوجهات الاستقطاع.
  const { data: categoriesData } = useIpcQuery(
    "categories:list",
    null as never,
    { cacheKey: "categories:list:all" }
  );
  const categories = (categoriesData ?? []) as CategoryResult[];
  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  // إحصائيات البطاقات — من الباك-إند (stats تُحسب فوق كل الأقساط المطابقة
  // للفلاتر والبحث وليس صفحة الـ 50 المعروضة فقط). إن غابت (باك-إند قديم)
  // نعود مؤقتًا للحساب المحلي من صفحة العرض بأرقام جزئية.
  const stats = useMemo(() => {
    if (data?.stats) return data.stats;
    return computeStats(items);
  }, [data, items]);

  // اسم الفئة المفلترة (للوصف العلوي) — من قاعدة البيانات
  const filteredCategoryName =
    categoryFilter > 0
      ? categories.find((c) => c.id === categoryFilter)?.name
      : null;

  // اسم الحالة المفلترة (للوصف العلوي) — null عند «كل الحالات»
  const filteredStatusName =
    statusFilter === "all"
      ? null
      : t(`debits.status.${statusFilter}` as never);

  // ============================================================
  // Mutations
  // ============================================================
  // تصدير الزبائن الحديثو التسجيل (كان ETAT BALAYAGE — نفس القناة
  // debits:exportBalayage لكن الخدمة صارت تصدّر قائمة الزبائن الجدد)
  const exportMutation = useIpcMutation("debits:exportBalayage", {
    onSuccess: (res) => {
      toast.success(t("debits.exportNewCustomersSuccess", { count: res.rowCount }));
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
      // [علّة الفلترة] invalidateIpcQueryPrefix يحذف الكاش فقط ولا يُبلّغ
      // المكوّن — بدون refetch تبقى القائمة بالبيانات القديمة حتى تغيير
      // الفلتر يدويًا. نُبطل كاش الشهر كله (كل الفئات/الحالات/الصفحات)
      // ثم نعيد الجلب فورًا.
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}`);
      refetch();
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // تحديث حالة قسط
  const updateStatusMutation = useIpcMutation("debits:updateStatus", {
    onSuccess: () => {
      toast.success(t("debits.updateStatus"));
      // [علّة الفلترة] نفس السبب — الحذف من الكاش لا يُحدّث الشاشة؛
      // refetch يجلب الحالات الجديدة فورًا (والصف المتحرر من الفلتر يختفي).
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}`);
      refetch();
      setStatusEditTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // تقسيم قسط
  const splitMutation = useIpcMutation("debits:splitInstallment", {
    onSuccess: (res) => {
      toast.success(t("debits.splitSuccess", { parts: res.parts }));
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}`);
      refetch();
      setSplitTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // إلغاء تقسيم
  const unsplitMutation = useIpcMutation("debits:unsplitInstallment", {
    onSuccess: (res) => {
      toast.success(
        t("debits.unsplitSuccess", { amount: formatDzd(res.restoredAmount) })
      );
      invalidateIpcQueryPrefix(`debits:getMonthly:${year}:${month}`);
      refetch();
      setUnsplitTarget(null);
    },
    onError: (err) => toast.error(translateError(err, t)),
  });

  // نافذة تحديث الحالة
  const [statusEditTarget, setStatusEditTarget] = useState<Installment | null>(null);
  // نافذة تقسيم قسط
  const [splitTarget, setSplitTarget] = useState<Installment | null>(null);
  // تأكيد إلغاء تقسيم (الهدف: الأصل أو أي جزء)
  const [unsplitTarget, setUnsplitTarget] = useState<Installment | null>(null);
  // ملخص استيراد RETOUR — نتيجة debits:importRetour (عدّادات + تفاصيل الزبائن)
  const [importSummary, setImportSummary] = useState<RetourImportResult | null>(null);

  // ============================================================
  // Handlers
  // ============================================================
  async function handleExport() {
    // الشهر/السنة المختاران هنا = فترة التسجيل (createdAt) وليس شهر
    // استحقاق الأقساط: الافتراضي الشهر الحالي = الزبائن الحديثو التسجيل.
    // فلتر الفئة (إن اختير) يقصّ القائمة على زبائن لهم بند في تلك الفئة.
    await exportMutation.mutateAsync({
      month,
      year,
      categoryId: categoryFilter > 0 ? categoryFilter : undefined,
    });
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

  // خيارات فلتر الحالة في نافذة تحديث الحالة — الحالات الست (بدون split)
  // ملاحظة: فلتر الشاشة نفسه أصبح أزرارًا (STATUS_FILTER_BUTTONS أعلاه)

  // ============================================================
  // Render
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("debits.title")}
        description={`${monthLabel(month, t)} ${year} — ${filteredCategoryName ?? t("debits.allCategories")}${filteredStatusName ? ` — ${filteredStatusName}` : ""}`}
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
                {t("debits.exportNewCustomers")}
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

      {/* تحذير تلقائي — نسخة خدمة الاقتطاع في الباك-إند قديمة: إن غابت علامة
          الإصدار من نتيجة getMonthly أو اختلفت فالملفات الخلفية لم تُنسخ/لم
          يُعَد تشغيل التطبيق، والفلترة بالحالة والفئة والبحث والإحصائيات
          الكاملة وتوجيه CompteB لن تعمل */}
      {backendStale && (
        <div className="rounded-lg border border-[var(--color-warning-600)] bg-[var(--color-warning-100)] p-3 text-sm text-[var(--text-primary)]">
          <span className="font-semibold">
            ⚠️ نسخة الباك-إند المشغّلة ({serviceVersion ?? "غير معروفة"}) لا تدعم
            البحث ولا الإحصائيات الكاملة.
          </span>{" "}
          استبدل الملفين{" "}
          <code className="font-mono">debits.service.ts</code> و{" "}
          <code className="font-mono">debits.schema.ts</code> بالنسخة v4 المرسلة
          ثم أعد تشغيل التطبيق بالكامل — كود main لا يُحمّل ساخنًا. حتى ذلك
          تُعرض الإحصائيات من صفحة العرض الحالية (50 صفًا) بأرقام جزئية.
        </div>
      )}

      {/* تحذير أحمر — الخدمة الجديدة مشغّلة (الإصدار صحيح) لكن حقل status
          يُسقط قبل وصوله إليها: debits.schema.ts القديم يسقطه في withValidation.
          العرض يصحّح الفلترة مؤقتًا على الواجهة (شبكة الأمان أعلاه) */}
      {/* {!backendStale && serverIgnoringStatus && (
        <div className="rounded-lg border border-[var(--color-danger-600)] bg-[var(--color-danger-100)] p-3 text-sm text-[var(--text-primary)]">
          <span className="font-semibold">
            ⚠️ الباك-إند يتجاهل فلتر الحالة رغم أن إصدار الخدمة صحيح (v3).
          </span>{" "}
          السبب شبه المؤكد: ملف{" "}
          <code className="font-mono">debits.schema.ts</code> المشغّل قديم —
          وسيط التحقق يسقط حقل status قبل وصوله إلى الخدمة. استبدله بالنسخة
          المرسلة وأعد تشغيل التطبيق بالكامل.
        </div>
      )} */}

      {/* شريط فلترة الشهر/السنة/الفئة + البحث بالاسم أو CCP — الفئات من قاعدة البيانات */}
      <Card>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
              <Label>{t("contracts.category")}</Label>
              <Select
                options={[
                  { value: 0, label: t("debits.allCategories") },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(Number(e.target.value))}
              />
            </div>
          </div>

          {/* بحث بالاسم أو حساب CCP — يعمل فوق كل الفلاتر (الشهر/السنة/الفئة/الحالة)
              ويؤثر أيضًا على البطاقات الإحصائية والترقيم. 300ms debounce —
              لا طلب IPC عند كل ضغطة مفتاح */}
          <div>
            <Label htmlFor="debits-search">{t("debits.search")}</Label>
            <div className="relative w-full">
              <span className="pointer-events-none absolute inset-y-0 inline-start-0 flex items-center ps-3 text-[var(--text-muted)]">
                <Search className="h-4 w-4" />
              </span>
              <Input
                id="debits-search"
                type="text"
                className="ps-10 pe-10"
                placeholder={t("debits.searchPlaceholder")}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute inset-y-0 inline-end-0 flex items-center pe-3 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label={t("common.cancel")}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* فلتر حالة الاقتطاع — أزرار: الكل / مقتطع / مرفوض / معارضة / حساب مغلق.
              كل ضغطة تُغيّر statusFilter → يتغيّر cacheKey → إعادة جلب فورية
              من الباك-إند بالحالة المختارة */}
          <div>
            <Label>{t("debits.filterStatus")}</Label>
            <div className="mt-1 flex flex-wrap gap-2">
              {STATUS_FILTER_BUTTONS.map((btn) => {
                const active = statusFilter === btn.value;
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() => setStatusFilter(btn.value)}
                    className={
                      "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors " +
                      (active
                        ? "border-[var(--color-primary-600)] bg-[var(--color-primary-600)] text-white shadow-sm"
                        : "border-[var(--border-light)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]")
                    }
                  >
                    {t(btn.labelKey as never)}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* فئات الاقتطاع المسجلة — حسابات CCP تُجلب من قاعدة البيانات */}
      {activeCategories.length > 0 && (
        <div className="rounded-lg border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] p-3 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--color-primary-700)]">
            {t("contracts.categoryDestination")}:
          </span>{" "}
          {activeCategories
            .map((c) => `${c.name} — CCP ${categoryCcpLabel(c)}`)
            .join("  ·  ")}
        </div>
      )}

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
        canSplit={canSplit}
        onSplit={setSplitTarget}
        onUnsplit={setUnsplitTarget}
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

      {/* نافذة تقسيم قسط */}
      {splitTarget && (
        <SplitInstallmentModal
          installment={splitTarget}
          isLoading={splitMutation.isLoading}
          onClose={() => setSplitTarget(null)}
          onConfirm={async (parts) => {
            await splitMutation.mutateAsync({
              installmentId: splitTarget.id,
              parts,
            });
          }}
        />
      )}

      {/* تأكيد إلغاء التقسيم */}
      <Modal
        open={unsplitTarget !== null}
        onClose={() => setUnsplitTarget(null)}
        size="sm"
        title={t("debits.unsplitTitle")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setUnsplitTarget(null)}
              disabled={unsplitMutation.isLoading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={async () => {
                if (!unsplitTarget) return;
                // يُمرَّر معرّف أي صف (أصل أو جزء) — الـ backend يحدد الأصل
                await unsplitMutation.mutateAsync({ installmentId: unsplitTarget.id });
              }}
              isLoading={unsplitMutation.isLoading}
              disabled={unsplitMutation.isLoading}
            >
              {t("common.confirm")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {unsplitTarget && (
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {unsplitTarget.customerNameSnapshot}
              <span className="mx-2 font-mono text-xs text-[var(--text-muted)]">
                {unsplitTarget.reference}
              </span>
            </p>
          )}
          <p className="text-sm text-[var(--text-secondary)]">
            {t("debits.unsplitWarning")}
          </p>
        </div>
      </Modal>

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
  canSplit,
  onSplit,
  onUnsplit,
}: {
  items: Installment[];
  isLoading: boolean;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onEditStatus: (inst: Installment) => void;
  canSplit: boolean;
  onSplit: (inst: Installment) => void;
  onUnsplit: (inst: Installment) => void;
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
        <div>
          <span className="font-semibold text-[var(--text-primary)]">
            {formatDzd(i.amount)}
          </span>
          {/* [تقسيم الاقتطاع] شارة «جزء i/N» على أجزاء القسط المقسّم */}
          {i.splitParentId != null && i.splitIndex != null && i.splitTotal != null && (
            <p className="text-[10px] font-medium text-[var(--color-primary-600)]">
              {t("debits.partOf", { index: i.splitIndex, total: i.splitTotal })}
            </p>
          )}
        </div>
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
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ChevronDown className="h-3.5 w-3.5" />}
            onClick={() => onEditStatus(inst)}
          >
            {t("debits.updateStatus")}
          </Button>
          {/* [تقسيم الاقتطاع] زر التقسيم للأقساط المعلقة غير المقسّمة فقط */}
          {canSplit && inst.status === "pending" && inst.splitParentId == null && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Scissors className="h-3.5 w-3.5" />}
              onClick={() => onSplit(inst)}
            >
              {t("debits.split")}
            </Button>
          )}
          {/* زر إلغاء التقسيم يظهر على أجزاء القسط المقسّم */}
          {canSplit && inst.splitParentId != null && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Undo2 className="h-3.5 w-3.5" />}
              onClick={() => onUnsplit(inst)}
            >
              {t("debits.unsplit")}
            </Button>
          )}
        </div>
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
// نافذة تقسيم قسط — معاينة حيّة للأجزاء قبل التأكيد
// ============================================================
function SplitInstallmentModal({
  installment,
  isLoading,
  onClose,
  onConfirm,
}: {
  installment: Installment;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (parts: number) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [parts, setParts] = useState<number>(MIN_PARTS);

  // تقييد المدخل: عدد صحيح ضمن [MIN_PARTS, MAX_PARTS]
  function handlePartsChange(raw: string) {
    const n = parseInt(raw, 10);
    if (isNaN(n)) {
      setParts(MIN_PARTS);
      return;
    }
    setParts(Math.min(MAX_PARTS, Math.max(MIN_PARTS, n)));
  }

  // حساب الأجزاء — نفس رياضيات الـ backend بالسنتيم:
  // التقسيم متساوٍ وأي كسور تُرصّ في الجزء الأخير (المجموع = الأصل بالضبط)
  const amounts = useMemo(
    () => splitAmounts(installment.amount, parts),
    [installment.amount, parts]
  );
  const isUneven =
    amounts.length > 0 &&
    amounts.some((a) => a !== amounts[amounts.length - 1]);

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t("debits.splitTitle")}
      description={`${installment.customerNameSnapshot} — ${installment.reference}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => onConfirm(parts)}
            isLoading={isLoading}
            disabled={isLoading}
          >
            {t("common.confirm")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* معلومات القسط الأصلي */}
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
        </div>

        {/* عدد الأجزاء */}
        <div>
          <Label required>{t("debits.partsCount")}</Label>
          <input
            type="number"
            min={MIN_PARTS}
            max={MAX_PARTS}
            step={1}
            inputMode="numeric"
            value={parts}
            onChange={(e) => handlePartsChange(e.target.value)}
            className="yc-input"
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {t("debits.splitNote")}
          </p>
        </div>

        {/* معاينة حيّة للأجزاء — كل جزء = سطر مستقل في ETAT BALAYAGE */}
        <div>
          <Label>{t("debits.splitPreview")}</Label>
          <table className="yc-table">
            <thead>
              <tr>
                <th className="text-start">#</th>
                <th className="text-start">{t("debits.customer")}</th>
                <th className="text-end">{t("debits.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {amounts.map((amount, idx) => {
                const isLast = idx === amounts.length - 1;
                return (
                  <tr key={idx}>
                    <td className="text-sm text-[var(--text-muted)]">{idx + 1}</td>
                    <td className="font-mono text-sm text-[var(--text-primary)]">
                      {installment.reference}-{idx + 1}
                    </td>
                    <td
                      className={
                        "text-end text-sm font-medium " +
                        (isLast && isUneven
                          ? "text-[var(--color-warning-600)]"
                          : "text-[var(--text-secondary)]")
                      }
                    >
                      {formatDzd(amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-light)]">
                <td colSpan={2} className="text-start text-sm font-semibold text-[var(--text-primary)]">
                  {t("common.total")}
                </td>
                <td className="text-end font-semibold text-[var(--text-primary)]">
                  {formatDzd(installment.amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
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
    // أصل مقسّم — لا يظهر في القائمة (مُستبعد server-side)، للاتمامة فقط
    split: "blue",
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

// [تقسيم الاقتطاع] حساب مبالغ الأجزاء بالسنتيم — نفس رياضيات الـ backend:
// تقسيم متساوٍ، وأي كسور تُرصّ في الجزء الأخير (المجموع = الأصل بالضبط).
function splitAmounts(amount: number, parts: number): number[] {
  const totalCentimes = Math.round(amount * 100);
  const base = Math.floor(totalCentimes / parts);
  const last = totalCentimes - base * (parts - 1);
  return Array.from({ length: parts }, (_, i) =>
    (i === parts - 1 ? last : base) / 100
  );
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
