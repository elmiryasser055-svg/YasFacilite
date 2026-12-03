// frontend/src/components/ui/Tabs.tsx
// YasFacilite — تبويبات بسيطة (Controlled).
//
// تحسينات Framer Motion:
//   - layoutId="tabs-active-bg" — المؤشر الزجاجي النشط ينتقل بنعومة
//     بين التبويبات (spring physics) بدل الظهور/الاختفاء المفاجئ.
//   - AnimatePresence mode="wait" لمحتوى التبويب (fade + slide عند التبديل).
//   - whileTap على أزرار التبويبات.
//   - احترام prefers-reduced-motion.

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/cn";
import {
  usePrefersReducedMotion,
  motionOrStatic,
  fadeIn,
} from "../../lib/animations";

export interface TabItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  // محتوى التبويب (يعرض أسفل الترويسة). اختياري — قد تُستعمل
  // Tabs كـ controlled + panel خارجي بدل children.
  children?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  defaultTab?: string;
  value?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function Tabs({
  items,
  defaultTab,
  value,
  onChange,
  className,
}: TabsProps) {
  const [internal, setInternal] = useState<string>(
    defaultTab ?? items[0]?.id ?? ""
  );
  const active = value ?? internal;
  const reduced = usePrefersReducedMotion();
  const contentV = motionOrStatic(fadeIn, reduced);

  const setActive = (id: string) => {
    if (onChange) onChange(id);
    else setInternal(id);
  };

  return (
    <div className={className}>
      <div className="flex gap-1 rounded-xl bg-[var(--bg-hover)] p-1">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={() => !item.disabled && setActive(item.id)}
              whileTap={!item.disabled && !reduced ? { scale: 0.96 } : undefined}
              className={cn(
                "relative flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                item.disabled && "cursor-not-allowed opacity-40"
              )}
            >
              {/* المؤشر النشط — layoutId يجعله ينتقل بين التبويبات */}
              {isActive && (
                <motion.div
                  layoutId="tabs-active-bg"
                  className="absolute inset-0 yc-glass-strong rounded-lg shadow-[var(--shadow-sm)]"
                  transition={
                    reduced
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 400, damping: 30 }
                  }
                />
              )}
              {/* المحتوى فوق المؤشر */}
              <span className="relative z-10 flex items-center gap-2">
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
                {item.badge && <span className="shrink-0">{item.badge}</span>}
              </span>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={active}
          variants={contentV}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-4"
        >
          {items.find((i) => i.id === active)?.children ?? null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// نسخة بسيطة مع panel كـ children لكل tab:
export function Tab({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
