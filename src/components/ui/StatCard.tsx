// frontend/src/components/ui/StatCard.tsx
// YasFacilite — بطاقة إحصائية للوحة المؤشرات.

import { cn } from "../../lib/cn";

export interface StatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  hint?: string;
  trend?: {
    direction: "up" | "down";
    text: string;
  };
  accent?: "primary" | "accent" | "success" | "warning" | "danger";
  className?: string;
}

const ACCENT: Record<NonNullable<StatCardProps["accent"]>, string> = {
  primary: "text-[var(--color-primary-600)] bg-[var(--color-primary-100)]",
  accent: "text-[var(--color-accent-600)] bg-[var(--color-accent-100)]",
  success: "text-[var(--color-success-600)] bg-[var(--color-success-100)]",
  warning: "text-[var(--color-warning-600)] bg-[var(--color-warning-100)]",
  danger: "text-[var(--color-danger-600)] bg-[var(--color-danger-100)]",
};

export function StatCard({
  label,
  value,
  icon,
  hint,
  trend,
  accent = "primary",
  className,
}: StatCardProps) {
  return (
    <div className={cn("yc-card flex items-start gap-4", className)}>
      {icon && (
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
            ACCENT[accent]
          )}
        >
          {icon}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-[var(--text-muted)]">{label}</p>
        <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
          {value}
        </p>
        {hint && (
          <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>
        )}
        {trend && (
          <p
            className={cn(
              "mt-1.5 text-xs font-medium",
              trend.direction === "up"
                ? "text-[var(--color-success-600)]"
                : "text-[var(--color-danger-600)]"
            )}
          >
            {trend.direction === "up" ? "↑" : "↓"} {trend.text}
          </p>
        )}
      </div>
    </div>
  );
}
