// frontend/src/components/ui/Card.tsx
// YasFacilite — بطاقة زجاجية. تستعمل yc-card من globals.css.

import { forwardRef } from "react";
import { cn } from "../../lib/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  // إضافة padding افتراضي (yc-card فيه p-5).
  noPadding?: boolean;
  hoverable?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    { className, noPadding = false, hoverable = false, children, ...rest },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn(
          "yc-card",
          noPadding && "!p-0",
          hoverable && "cursor-pointer hover:-translate-y-0.5",
          className
        )}
        {...rest}
      >
        {children}
      </div>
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
