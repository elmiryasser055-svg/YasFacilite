// frontend/src/components/ui/StatCard.tsx
// YasFacilite — بطاقة إحصائية للوحة المؤشرات.
//
// تحسينات Framer Motion:
//   - motion.div مع fadeInUp عند الظهور.
//   - AnimatedNumber: عدّاد من 0 إلى القيمة عند الظهور (للأرقام فقط).
//     النصوص المُنسَّقة (مثل "12 000,00 DA") تُعرض مباشرة بلا عدّاد.
//   - whileHover: رفع خفيف (y: -2) للإحساس بالتفاعل.
//   - احترام prefers-reduced-motion.

import { useEffect } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  animate,
} from "framer-motion";
import { cn } from "../../lib/cn";
import {
  fadeInUp,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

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

// ============================================================
// AnimatedNumber — عدّاد من 0 إلى value
// ============================================================
// يُستعمل فقط عندما تكون value رقمًا. النصوص المُنسَّقة تُعرض مباشرة.
function AnimatedNumber({ value, reduced }: { value: number; reduced: boolean }) {
  const count = useMotionValue(0);
  const display = useTransform(count, (v) => String(Math.round(v)));

  useEffect(() => {
    if (reduced) {
      count.set(value);
      return;
    }
    const controls = animate(count, value, {
      duration: 0.8,
      ease: "easeOut",
    });
    return () => controls.stop();
  }, [value, count, reduced]);

  return <motion.span>{display}</motion.span>;
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  trend,
  accent = "primary",
  className,
}: StatCardProps) {
  const reduced = usePrefersReducedMotion();
  const cardV = motionOrStatic(fadeInUp, reduced);

  return (
    <motion.div
      variants={cardV}
      initial="hidden"
      animate="show"
      whileHover={reduced ? undefined : { y: -2 }}
      transition={reduced ? { duration: 0.01 } : { duration: 0.2 }}
      className={cn("yc-card flex items-start gap-4", className)}
    >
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
          {typeof value === "number" ? (
            <AnimatedNumber value={value} reduced={reduced} />
          ) : (
            value
          )}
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
    </motion.div>
  );
}
