// frontend/src/components/ui/EmptyState.tsx
// YasFacilite — حالة فارغة (لا توجد بيانات).
//
// تحسينات Framer Motion:
//   - staggerContainer للأصل + staggerItem للأطفال (أيقونة → عنوان → وصف → إجراء).
//   - الأيقونة: fadeInScale إضافي (ظهور بنعومة + تكبير).
//   - احترام prefers-reduced-motion.

import { Inbox } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import {
  fadeInScale,
  staggerContainer,
  staggerItem,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const reduced = usePrefersReducedMotion();
  const containerV = motionOrStatic(staggerContainer, reduced);
  const itemV = motionOrStatic(staggerItem, reduced);
  const iconV = motionOrStatic(fadeInScale, reduced);

  return (
    <motion.div
      variants={containerV}
      initial="hidden"
      animate="show"
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className
      )}
    >
      <motion.div
        variants={iconV}
        className="rounded-full bg-[var(--bg-hover)] p-4 text-[var(--text-muted)]"
      >
        {icon ?? <Inbox className="h-8 w-8" />}
      </motion.div>
      <motion.h3
        variants={itemV}
        className="text-base font-semibold text-[var(--text-primary)]"
      >
        {title}
      </motion.h3>
      {description && (
        <motion.p
          variants={itemV}
          className="max-w-md text-sm text-[var(--text-muted)]"
        >
          {description}
        </motion.p>
      )}
      {action && (
        <motion.div variants={itemV} className="mt-2">
          {action}
        </motion.div>
      )}
    </motion.div>
  );
}
