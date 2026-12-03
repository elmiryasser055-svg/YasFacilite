// frontend/src/components/ui/Pagination.tsx
// YasFacilite — شريط ترقيم بسيط.
//
// تحسينات Framer Motion:
//   - layoutId="pagination-active" — خلفية الصفحة النشطة تنتقل بنعومة
//     بين أرقام الصفحات (spring physics).
//   - whileTap على أزرار أرقام الصفحات.
//   - أزرار first/prev/next/last تستعمل Button (له whileTap بالفعل).
//   - احترام prefers-reduced-motion.

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { Button } from "./Button";
import { usePrefersReducedMotion } from "../../lib/animations";

export interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
  className,
}: PaginationProps) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const safeTotal = Math.max(1, totalPages);

  // يبني قائمة صفحات مختصرة (1 … current-1 current current+1 … last).
  const pages: (number | "...")[] = [];
  const add = (n: number | "...") => pages.push(n);
  if (safeTotal <= 7) {
    for (let i = 1; i <= safeTotal; i++) add(i);
  } else {
    add(1);
    if (page > 3) add("...");
    for (let i = Math.max(2, page - 1); i <= Math.min(safeTotal - 1, page + 1); i++) {
      add(i);
    }
    if (page < safeTotal - 2) add("...");
    add(safeTotal);
  }

  const from = total === undefined ? undefined : (page - 1) * (pageSize ?? 0) + 1;
  const to = total === undefined ? undefined : Math.min(page * (pageSize ?? 0), total);

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <div className="text-xs text-[var(--text-muted)]">
        {total !== undefined && pageSize !== undefined ? (
          from && to
            ? `${t("common.showing")} ${from}-${to} ${t("common.of")} ${total}`
            : `${total} ${t("common.total")}`
        ) : (
          `${t("common.page")} ${page} ${t("common.of")} ${safeTotal}`
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(1)}
          disabled={page <= 1}
          aria-label={t("common.first")}
        >
          <ChevronsLeft className="h-4 w-4" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={t("common.previous")}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        {pages.map((p, i) =>
          p === "..." ? (
            <span key={`e${i}`} className="px-2 text-[var(--text-muted)]">
              …
            </span>
          ) : (
            <motion.button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              whileTap={!reduced ? { scale: 0.92 } : undefined}
              className={cn(
                "relative min-w-[2rem] rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                p === page
                  ? "text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {/* المؤشر النشط — layoutId يجعله ينتقل بين الصفحات */}
              {p === page && (
                <motion.div
                  layoutId="pagination-active"
                  className="absolute inset-0 rounded-lg bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] shadow-[var(--shadow-sm)]"
                  transition={
                    reduced
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 400, damping: 30 }
                  }
                />
              )}
              <span className="relative z-10">{p}</span>
            </motion.button>
          )
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= safeTotal}
          aria-label={t("common.next")}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(safeTotal)}
          disabled={page >= safeTotal}
          aria-label={t("common.last")}
        >
          <ChevronsRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
