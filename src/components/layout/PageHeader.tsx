
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/cn";
import {
  fadeInUp,
  fadeInScale,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  icon,
  actions,
  className,
}: PageHeaderProps) {
  const reduced = usePrefersReducedMotion();
  const container = motionOrStatic(fadeInUp, reduced);
  const iconV = motionOrStatic(fadeInScale, reduced);

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 pb-4",
        className
      )}
    >
      <div className="flex items-start gap-3">
        {icon && (
          <motion.div
            variants={iconV}
            initial="hidden"
            animate="show"
            whileHover={reduced ? undefined : { scale: 1.08 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.2 }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-100)] text-[var(--color-primary-700)] dark:text-[var(--color-primary-500)]"
          >
            {icon}
          </motion.div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[var(--text-primary)] md:text-2xl">
            {title}
          </h1>
          {/* الوصف يتبدّل حسب سياق الصفحة (مثلاً خطوة معالج الطباعة):
              AnimatePresence على النص نفسه يجعل التغيير fade + انزلاق
              صغير بدل القفزة النصية المفاجئة، مع احترام تقليل الحركة */}
          {description && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={description}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="mt-1 text-sm text-[var(--text-muted)]"
              >
                {description}
              </motion.p>
            </AnimatePresence>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </motion.div>
  );
}
