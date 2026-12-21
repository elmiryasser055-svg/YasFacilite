// frontend/src/components/print/StopPrelevementPicker.tsx
// YasFacilite — توقيف الاقتطاع / الخطوة 1: اختيار عدة زبائن.
//
// مكوّن مستقل (تقسيم مكوّنات صفحة الطباعة):
//   • بحث بالاسم / حساب CCP / الهاتف (debounced) — نفس قناة customers:search
//     مع زر مسح ودوران جلب داخل الحقل (نفس مظهر CustomerPicker).
//   • شارات فلترة بالفئات المحفوظة في قاعدة البيانات (categories:list)
//     — نفس آلية CustomerPicker، مع إعادة استعمال CategoryChip.
//   • بطاقات زبائن تُختار بالضغط (اختيار متعدد: إضافة/إزالة) مع
//     شريط المختارين كشارات قابلة للإزالة، وشريط سفلي ثابت فيه زر
//     المتابعة إلى الرسالة.
//
// الحركة (تحسين تجربة المستخدم):
//   • شارات المختارين تُضاف/تُزال بحركة popLayout spring — الشارات
//     تتمدد وتنكمش بنعومة بدل الظهور/الاختفاء المفاجئ.
//   • بطاقات النتائج تدخل بحركة stagger متدرجة (مفتاح على نتائج
//     البحث/الصفحة/الفئة)، والصح في avatar الزبون المختار يدخل بحركة
//     spring، مع رفع عند hover وضغطة عند tap.
//   • الشريط السفلي الثابت يصعد بحركة انزلاق عند اختيار أول زبون
//     ويهبط عند إفراغ القائمة (AnimatePresence)، بمظهر زجاجي معزز.
//   • كل الحركات تحترم prefers-reduced-motion عبر motionOrStatic.

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import type { Variants } from "framer-motion";
import {
  Ban,
  Check,
  Layers,
  MousePointerClick,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import { cn } from "../../lib/cn";

import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Pagination,
  Skeleton,
  Spinner,
} from "../ui";
import { useDebounce, useIpcQuery } from "../../hooks";
import {
  motionOrStatic,
  staggerContainer,
  staggerItem,
  usePrefersReducedMotion,
} from "../../lib/animations";
import { CategoryChip } from "./CustomerPicker";
import type { Customer } from "../../types";
import type { StopPrelevementController } from "./useStopPrelevement";

const CUSTOMER_PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// الخطوة 1: بحث الزبائن واختيار أحدهم أو أكثر
// ============================================================
export function StopPrelevementPicker({
  ctrl,
  canPrint,
}: {
  ctrl: StopPrelevementController;
  canPrint: boolean;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const gridV = motionOrStatic(staggerContainer, reduced);
  const itemV = motionOrStatic(staggerItem, reduced);

  const [searchInput, setSearchInput] = useState("");
  const { debounced: debouncedQuery } = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);
  // الفئة المختارة — null = كل الفئات
  const [categoryId, setCategoryId] = useState<number | null>(null);

  // الفئات من قاعدة البيانات — شارات التصفية (كل الفئات حتى الموقوفة:
  // بنود قديمة قد تظل مرتبطة بها).
  const categoriesQuery = useIpcQuery("categories:list", null, {
    cacheKey: "print:categories",
  });
  const categories = categoriesQuery.data ?? [];

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, categoryId]);

  const { data, isLoading } = useIpcQuery(
    "customers:search",
    {
      query: debouncedQuery,
      page,
      pageSize: CUSTOMER_PAGE_SIZE,
      categoryId: categoryId ?? undefined,
    },
    {
      cacheKey: `print:stop-cust-search:${debouncedQuery}:${page}:${
        categoryId ?? "all"
      }`,
    }
  );

  const customers = data?.items ?? [];
  const selectedIds = new Set(ctrl.customers.map((c) => c.id));

  // مفتاح مجموعة النتائج — تغيّر البحث/الصفحة/الفئة يعيد حركة الدخول
  const resultsKey = `${debouncedQuery}|${page}|${categoryId ?? "all"}`;

  return (
    <div className="space-y-4">
      {/* شريط البحث + الفلترة بالفئات + المختارون */}
      <Card>
        <CardContent>
          {/* البحث — أيقونة داخل الحقل + دوران جلب / زر مسح في الطرف الآخر */}
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-0 my-auto ms-3 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("print.searchPlaceholder")}
              className="ps-9 pe-10"
            />
            <span className="absolute inset-y-0 end-0 flex items-center pe-3">
              {isLoading ? (
                <Spinner size="sm" />
              ) : searchInput ? (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="rounded-full p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label={t("print.clearSearch")}
                  title={t("print.clearSearch")}
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </span>
          </div>

          {/* شارات الفلترة بالفئات */}
          {categories.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <Layers className="h-3.5 w-3.5" />
                {t("print.filterByCategory")}:
              </span>
              <CategoryChip
                label={t("print.allCategories")}
                active={categoryId === null}
                onClick={() => setCategoryId(null)}
              />
              {categories.map((c) => (
                <CategoryChip
                  key={c.id}
                  label={c.name}
                  active={categoryId === c.id}
                  onClick={() =>
                    setCategoryId(categoryId === c.id ? null : c.id)
                  }
                  muted={!c.isActive}
                />
              ))}
            </div>
          )}

          {/* شريط المختارين — شارات تُضاف/تُزال بحركة popLayout */}
          {ctrl.customers.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <Check className="h-3.5 w-3.5" />
                {t("print.stopSelected")}:
              </span>
              <AnimatePresence initial={false} mode="popLayout">
                {ctrl.customers.map((c) => (
                  <motion.span
                    key={c.id}
                    layout
                    initial={reduced ? false : { opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
                    transition={{
                      type: "spring",
                      stiffness: 400,
                      damping: 26,
                    }}
                    className="inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--color-primary-600)] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    <span className="max-w-44 truncate">
                      {c.firstName} {c.lastName}
                    </span>
                    <button
                      type="button"
                      onClick={() => ctrl.removeCustomer(c.id)}
                      className="rounded-full p-0.5 transition-colors hover:bg-white/20"
                      aria-label={t("print.stopRemove")}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
              <button
                type="button"
                onClick={ctrl.clearCustomers}
                className="text-xs font-medium text-[var(--color-danger-500)] hover:underline"
              >
                {t("print.stopClearAll")}
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* تلميح الاختيار */}
      <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
        <MousePointerClick className="h-4 w-4 shrink-0 text-[var(--color-primary-500)]" />
        {t("print.stopStep1Hint")}
      </p>

      {/* نتائج الزبائن — بطاقات للاختيار المتعدد تدخل بحركة stagger */}
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl border border-[var(--border)] p-4"
            >
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2.5 h-3 w-1/2" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          ))}
        </div>
      ) : customers.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={
                debouncedQuery ? (
                  <Search className="h-8 w-8" />
                ) : (
                  <User className="h-8 w-8" />
                )
              }
              title={
                debouncedQuery
                  ? t("customers.noResults")
                  : t("print.noCustomers")
              }
              description={
                categoryId !== null
                  ? t("print.noCustomersInCategory")
                  : t("print.searchHint")
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <motion.div
            key={resultsKey}
            variants={gridV}
            initial="hidden"
            animate="show"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
          >
            {customers.map((c) => (
              <StopCustomerCard
                key={c.id}
                customer={c}
                itemVariants={itemV}
                selected={selectedIds.has(c.id)}
                disabled={!canPrint}
                onToggle={() => ctrl.toggleCustomer(c)}
              />
            ))}
          </motion.div>
          {data && data.total > 0 && (
            <Pagination
              page={page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={CUSTOMER_PAGE_SIZE}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* الشريط السفلي الثابت — يصعد عند اختيار أول زبون ويهبط عند
          الإفراغ (AnimatePresence) — زجاج معزز + عدّاد + متابعة */}
      <AnimatePresence initial={false}>
        {ctrl.customers.length > 0 && (
          <motion.div
            key="stop-picker-bottom-bar"
            initial={reduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="sticky bottom-4 z-10"
          >
            <Card className="yc-glass-strong">
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <Badge color="blue">
                  {t("print.stopSelectedCount", {
                    count: ctrl.customers.length,
                  })}
                </Badge>
                <Button
                  onClick={ctrl.gotoCompose}
                  leftIcon={<Ban className="h-4 w-4" />}
                >
                  {t("print.stopContinue")}
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// بطاقة زبون للاختيار المتعدد — الضغط يضيفه/يزيله من قائمة التوقيف
// الصح في الـ avatar يدخل بحركة spring عند الاختيار، والبطاقة ترتفع
// عند hover وتنضغط عند tap (Framer Motion بدل transition-all)
// ============================================================
function StopCustomerCard({
  customer,
  itemVariants,
  selected,
  disabled,
  onToggle,
}: {
  customer: Customer;
  itemVariants: Variants;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const initials =
    `${customer.firstName?.[0] ?? ""}${customer.lastName?.[0] ?? ""}`.trim() ||
    "?";

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      variants={itemVariants}
      whileHover={reduced || disabled ? undefined : { y: -3 }}
      whileTap={reduced || disabled ? undefined : { scale: 0.98 }}
      className={cn(
        "group flex h-full w-full items-center gap-3 rounded-xl border p-4 text-start transition-[border-color,box-shadow,background-color] duration-200",
        selected
          ? "border-[var(--color-primary-600)] bg-[var(--color-primary-50)] shadow-[var(--shadow-sm)]"
          : "border-[var(--border)] hover:border-[var(--color-primary-500)] hover:bg-[var(--bg-hover)] hover:shadow-[var(--shadow-md)]",
        "disabled:cursor-not-allowed disabled:opacity-50"
      )}
    >
      <motion.div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
          selected
            ? "bg-[var(--color-primary-600)] text-white"
            : "bg-[var(--color-primary-100)] text-[var(--color-primary-700)]"
        )}
        animate={reduced ? undefined : { scale: selected ? 1.08 : 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 20 }}
      >
        {selected ? (
          <motion.span
            className="flex"
            initial={reduced ? false : { scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
          >
            <Check className="h-5 w-5" />
          </motion.span>
        ) : (
          initials
        )}
      </motion.div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-[var(--text-primary)]">
          {customer.firstName} {customer.lastName}
        </p>
        <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-[var(--text-muted)]">
          {customer.ccp} / {customer.ccpKey}
        </p>
        {customer.phone && (
          <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
            {customer.phone}
          </p>
        )}
      </div>
      <span
        className={cn(
          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
          selected
            ? "bg-[var(--color-primary-600)] text-white"
            : "bg-[var(--bg-hover)] text-[var(--text-muted)] group-hover:bg-[var(--color-primary-600)] group-hover:text-white"
        )}
      >
        {selected ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </span>
    </motion.button>
  );
}
