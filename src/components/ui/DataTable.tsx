// frontend/src/components/ui/DataTable.tsx
// YasFacilite — جدول بيانات موحّد.
// ميزات: columns موقّعة، pagination مدمج، empty/loading states، sorting اختياري.
// RTL-safe — يلتزم بـ inline-start/end عبر logical classes.
//
// ⚡ أداء الظهور (الشكاوى السابقة عن بطء شاشة الاقتطاعات):
//   - الجداول الصغيرة (≤ SMALL_TABLE_MAX) تحتفظ بحركة stagger جميلة.
//   - الجداول الكبيرة (مثل الاقتطاعات 50 صفًا) تُعرض بلا أي حركة:
//     stagger 0.03s × 50 صفًا كان يؤخر ظهور آخر صف ~1.5 ثانية،
//     ونسخ motion لكل صف كانت تكلفة إضافية على المحرك.
//   - احترام prefers-reduced-motion في الجداول الصغيرة.

import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpDown, ChevronUp, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { EmptyState } from "./EmptyState";
import { SkeletonRow } from "./Skeleton";
import { Pagination } from "./Pagination";
import {
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";
import type { Variants } from "framer-motion";

// ============================================================
// أنواع العمود
// ============================================================
export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  align?: "start" | "center" | "end";
  width?: string;
  sticky?: "start" | "end";
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  isLoading?: boolean;
  loadingRows?: number;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };
  rowActions?: (row: T) => ReactNode;
  toolbar?: ReactNode;
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: ReactNode;
  className?: string;
}

// ============================================================
// حدّ الجدول الصغير — حتى هذا العدد نُبقي حركة الظهور المتدرجة،
// وفوقه الظهور فوري بلا حركة (الأداء قبل الزينة في الجداول الكبيرة).
// ============================================================
const SMALL_TABLE_MAX = 12;

// ============================================================
// Variants خاصة بالجدول (opacity فقط — لا transform على tr)
// ============================================================
const TABLE_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.03, delayChildren: 0.02 },
  },
};

const TABLE_ROW: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  loadingRows = 5,
  pagination,
  rowActions,
  toolbar,
  onRowClick,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  className,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const reduced = usePrefersReducedMotion();

  const containerV = motionOrStatic(TABLE_CONTAINER, reduced);
  const rowV = motionOrStatic(TABLE_ROW, reduced);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const arr = [...rows];
    arr.sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va === vb) return 0;
      const cmp = va < vb ? -1 : 1;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [rows, columns, sortKey, sortDir]);

  // الجداول الكبيرة (اقتطاعات: 50 صفًا) بلا حركة — الظهور فوري.
  // أيضًا أثناء التحميل (skeleton) بلا حركة حتى يظهر فورًا.
  const animateRows = !isLoading && sortedRows.length <= SMALL_TABLE_MAX;

  const handleSort = (col: Column<T>) => {
    if (!col.sortValue) return;
    if (sortKey === col.key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
  };

  const alignClass = (a?: "start" | "center" | "end") =>
    a === "center" ? "text-center" : a === "end" ? "text-end" : "text-start";

  const allCols = rowActions
    ? [
        ...columns,
        {
          key: "__actions",
          header: t("common.actions"),
          render: rowActions,
          align: "end" as const,
          sticky: "end" as const,
        },
      ]
    : columns;

  // محتوى tbody — مشترك بين المسار المتحرك والمسار الفوري
  function bodyRows(): ReactNode {
    if (isLoading) return <SkeletonRow cols={allCols.length} />;
    if (sortedRows.length === 0) {
      return (
        <tr>
          <td colSpan={allCols.length} className="p-0">
            <EmptyState
              title={emptyTitle ?? t("common.noResults")}
              description={emptyDescription}
              icon={emptyIcon}
            />
          </td>
        </tr>
      );
    }
    return sortedRows.map((row) => {
      const cells = allCols.map((col) => (
        <td
          key={col.key}
          className={cn(
            alignClass(col.align),
            col.sticky === "end" && "sticky inline-end-0 bg-[var(--bg-card-solid)]",
            col.sticky === "start" && "sticky inline-start-0"
          )}
        >
          {col.render(row)}
        </td>
      ));
      const rowProps = {
        key: rowKey(row),
        onClick: onRowClick ? () => onRowClick(row) : undefined,
        className: cn(onRowClick && "cursor-pointer"),
      };
      // صفوف الجداول الصغيرة فقط تُحَرَّك؛ الكبيرة tr عادي
      return animateRows ? (
        <motion.tr {...rowProps} variants={rowV}>
          {cells}
        </motion.tr>
      ) : (
        <tr {...rowProps}>{cells}</tr>
      );
    });
  }

  return (
    <div className={cn("yc-card !p-0", className)}>
      {toolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-light)] p-4">
          {toolbar}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="yc-table">
          <thead>
            <tr>
              {allCols.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    alignClass(col.align),
                    col.sticky === "end" && "sticky inline-end-0",
                    col.sticky === "start" && "sticky inline-start-0",
                    col.sortValue && "cursor-pointer select-none"
                  )}
                  onClick={() => handleSort(col)}
                >
                  <div className="flex items-center gap-1">
                    <span>{col.header}</span>
                    {col.sortValue && sortKey !== col.key && (
                      <ArrowUpDown className="h-3 w-3 opacity-40" />
                    )}
                    {col.sortValue && sortKey === col.key && (
                      sortDir === "asc"
                        ? <ChevronUp className="h-3 w-3" />
                        : <ChevronDown className="h-3 w-3" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          {animateRows ? (
            <motion.tbody
              // key يتغيّر مع رقم الصفحة → إعادة تشغيل stagger عند التنقل
              key={pagination ? `page-${pagination.page}` : "all"}
              variants={containerV}
              initial="hidden"
              animate="show"
            >
              {bodyRows()}
            </motion.tbody>
          ) : (
            <tbody>{bodyRows()}</tbody>
          )}
        </table>
      </div>

      {pagination && (
        <div className="border-t border-[var(--border-light)] p-4">
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            pageSize={pagination.pageSize}
            onPageChange={pagination.onPageChange}
          />
        </div>
      )}
    </div>
  );
}
