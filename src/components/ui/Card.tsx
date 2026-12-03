// frontend/src/components/ui/Card.tsx
// YasFacilite — بطاقة زجاجية. تستعمل yc-card من globals.css.
//
// تحسينات Framer Motion:
//   - motion.div بدل div (لدعم whileHover).
//   - hoverable: whileHover رفع خفيف (y: -2) بدل CSS hover:-translate-y-0.5
//     (أنعم + يتحكم به Framer Motion بدل CSS transition).
//   - لا نضيف mount animation افتراضيًا (تفادي double-animation مع pageVariants
//     في AppLayout). المطور يمكنه تمرير className مع animate-* إن أراد.
//   - احترام prefers-reduced-motion.

import { forwardRef } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../lib/animations";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  noPadding?: boolean;
  hoverable?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    { className, noPadding = false, hoverable = false, children, ...rest },
    ref
  ) => {
    const reduced = usePrefersReducedMotion();

    return (
      <motion.div
        ref={ref}
        whileHover={hoverable && !reduced ? { y: -2 } : undefined}
        transition={reduced ? { duration: 0.01 } : { duration: 0.2 }}
        className={cn(
          "yc-card",
          noPadding && "!p-0",
          hoverable && "cursor-pointer",
          className
        )}
        {...rest}
      >
        {children}
      </motion.div>
    );
  }
);

Card.displayName = "Card";

// ============================================================
// CardHeader — رأس البطاقة
// ============================================================
export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b border-[var(--border-light)] pb-4",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h3>
        {description && (
          <p className="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// ============================================================
// CardContent — محتوى البطاقة
// ============================================================
export function CardContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("pt-4", className)}>{children}</div>;
}
