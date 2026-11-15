// frontend/src/components/ui/Tabs.tsx
// YasFacilite — تبويبات بسيطة (Controlled).

import { useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";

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
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={() => !item.disabled && setActive(item.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all",
                isActive
                  ? "yc-glass-strong text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                item.disabled && "cursor-not-allowed opacity-40"
              )}
            >
              {item.icon && <span className="shrink-0">{item.icon}</span>}
              <span>{item.label}</span>
              {item.badge && <span className="shrink-0">{item.badge}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-4">
        {items.find((i) => i.id === active)?.children ?? null}
      </div>
    </div>
  );
}

// نسخة بسيطة مع panel كـ children لكل tab:
export function Tab({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
