// frontend/src/components/ui/FieldError.tsx
// YasFacilite — رسالة خطأ لحقل النموذج.
//
// تحسينات Framer Motion:
//   - AnimatePresence للظهور/الاختفاء (بدل الإرجاع null المفاجئ).
//   - slide-down + fade عند الظهور، slide-up + fade عند الاختفاء.
//   - أيقونة AlertCircle: scale-in خفيف.
//   - احترام prefers-reduced-motion.

import { AlertCircle } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/cn";
import {
  usePrefersReducedMotion,
  motionOrStatic,
  fadeInDown,
  fadeInScale,
} from "../../lib/animations";

export interface FieldErrorProps {
  error?: string | null;
  className?: string;
}

export function FieldError({ error, className }: FieldErrorProps) {
  const reduced = usePrefersReducedMotion();
  const textV = motionOrStatic(fadeInDown, reduced);
  const iconV = motionOrStatic(fadeInScale, reduced);

  return (
    <AnimatePresence mode="wait">
      {error ? (
        <motion.p
          key={error}
          variants={textV}
          initial="hidden"
          animate="show"
          exit="exit"
          className={cn(
            "mt-1.5 flex items-center gap-1 text-xs text-[var(--color-danger-600)]",
            className
          )}
        >
          <motion.span
            variants={iconV}
            initial="hidden"
            animate="show"
            className="flex shrink-0 items-center"
          >
            <AlertCircle className="h-3.5 w-3.5" />
          </motion.span>
          <span>{error}</span>
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}
