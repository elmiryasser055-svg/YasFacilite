// frontend/src/components/print/CustomerPicker.tsx
// YasFacilite — الخطوة 1 في صفحة الطباعة: اختيار الزبون.
//
// مكوّن مستقل (تقسيم مكوّنات صفحة الطباعة):
//   • بحث بالاسم / CCP / الهاتف (debounced) مع أيقونة داخل الحقل.
//   • زر مسح البحث (X) يظهر فقط عند وجود نص، ودوران جلب صغير داخل
//     الحقل أثناء البحث — تغذية بصرية فورية دون خروج من الحقل.
//   • فلترة بالفئات المحفوظة في قاعدة البيانات (categories:list) —
//     شارات قابلة للاختيار تُمرّر categoryId إلى customers:search فيقصّ
//     الخادم النتائج على زبائن لهم بند في الفئة المختارة.
//   • بطاقات زبائن بدل جدول — أسرع قراءةً واختيارًا، مع ترقيم صفحات.
//
// الحركة (تحسين تجربة المستخدم):
//   • بطاقات النتائج تدخل بحركة stagger متدرجة، وتُعاد عند تغيّر
//     البحث/الصفحة/الفئة (مفتاح على مجموعة النتائج) فالانتقال بين
//     الصفحات يُحسّ كتدفق لا كاستبدال مفاجئ.
//   • hover يرفع البطاقة قليلًا (y:-3) والضغط يضغطها (scale:0.98) —
//     عبر Framer Motion بدل CSS transition-all كي لا تتعارض الحركتان.
//   • شارات الفئات تنضغط بنعومة (whileTap scale:0.94).
//   • كل الحركات تحترم prefers-reduced-motion عبر motionOrStatic.
//
// ملاحظة: CategoryChip مُصدَّرة ليعيد استعمالها مُنتقي زبائن رسالة
// توقيف الاقتطاع (StopPrelevementPicker) بنفس المظهر.

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { Layers, Printer, Search, User, X } from "lucide-react";
import { cn } from "../../lib/cn";

import {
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
import type { CategoryResult, Customer } from "../../types";

const CUSTOMER_PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;

// ============================================================
// الخطوة 1: بحث الزبائن واختيار أحدهم
// ============================================================
export function CustomerPicker({
  canPrint,
  onSelect,
}: {
  canPrint: boolean;
  onSelect: (c: Customer) => void;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  // variants متحركة أو ساكنة (تقليل الحركة)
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
      cacheKey: `print:cust-search:${debouncedQuery}:${page}:${
        categoryId ?? "all"
      }`,
    }
  );

  const customers = data?.items ?? [];

  // مفتاح مجموعة النتائج — تغيّر البحث/الصفحة/الفئة يعيد تشغيل
  // حركة الدخول المتدرجة للبطاقات (إحساس تجدّد النتائج).
  const resultsKey = `${debouncedQuery}|${page}|${categoryId ?? "all"}`;

  return (
    <div className="space-y-4">
      {/* شريط البحث + الفلترة بالفئات */}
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

          {/* شارات الفلترة بالفئات — تظهر فقط إن وُجدت فئات في القاعدة */}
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
              {categories.map((c: CategoryResult) => (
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
        </CardContent>
      </Card>

      {/* نتائج الزبائن — بطاقات تدخل بحركة stagger */}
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
              <CustomerCard
                key={c.id}
                customer={c}
                disabled={!canPrint}
                itemVariants={itemV}
                onSelect={() => onSelect(c)}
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
    </div>
  );
}

// ============================================================
// بطاقة زبون — الضغط عليها يختاره للطباعة
// motion.button: رفع عند hover وضغطة عند tap — transitions CSS تُقيَّد
// على الألوان/الحدود/الظل فقط كي لا تتعارض مع transform المُدار بـ Framer
// ============================================================
function CustomerCard({
  customer,
  disabled,
  itemVariants,
  onSelect,
}: {
  customer: Customer;
  disabled: boolean;
  itemVariants: Variants;
  onSelect: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const initials =
    `${customer.firstName?.[0] ?? ""}${customer.lastName?.[0] ?? ""}`.trim() ||
    "?";

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      variants={itemVariants}
      whileHover={reduced || disabled ? undefined : { y: -3 }}
      whileTap={reduced || disabled ? undefined : { scale: 0.98 }}
      className={cn(
        "group flex h-full w-full items-center gap-3 rounded-xl border border-[var(--border)] p-4 text-start",
        "transition-[border-color,box-shadow,background-color] duration-200",
        "hover:border-[var(--color-primary-500)] hover:bg-[var(--bg-hover)] hover:shadow-[var(--shadow-md)]",
        "disabled:cursor-not-allowed disabled:opacity-50"
      )}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-sm font-bold text-[var(--color-primary-700)]">
        {initials}
      </div>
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
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-hover)] text-[var(--text-muted)] transition-colors group-hover:bg-[var(--color-primary-600)] group-hover:text-white">
        <Printer className="h-4 w-4" />
      </span>
    </motion.button>
  );
}

// ============================================================
// شارة فئة الاقتطاع — زر فلترة دائري (شريحة) بضغطة ناعمة
// مُصدَّرة ليعاد استعمالها في StopPrelevementPicker (رسالة التوقيف)
// ============================================================
export function CategoryChip({
  label,
  active,
  onClick,
  muted,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  muted?: boolean;
}) {
  const reduced = usePrefersReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={reduced ? undefined : { scale: 0.94 }}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-transparent bg-[var(--color-primary-600)] text-white shadow-[var(--shadow-sm)]"
          : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
        muted && !active && "opacity-60"
      )}
    >
      {label}
    </motion.button>
  );
}
