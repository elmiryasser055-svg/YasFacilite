// frontend/src/components/ui/Label.tsx
// YasFacilite — تسمية حقل مع علامة "مطلوب" اختيارية.

import { cn } from "../../lib/cn";

export interface LabelProps
  extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  optional?: boolean;
  hint?: string;
}

export function Label({
  required = false,
  optional = false,
  hint,
  className,
  children,
  ...rest
}: LabelProps) {
  return (
    <label
      className={cn(
        "mb-1.5 flex items-center gap-1 text-sm font-medium text-[var(--text-primary)]",
        className
      )}
      {...rest}
    >
      <span>{children}</span>
      {required && <span className="text-[var(--color-accent-500)]">*</span>}
      {optional && (
        <span className="text-xs font-normal text-[var(--text-muted)]">
          (اختياري)
        </span>
      )}
      {hint && (
        <span className="text-xs font-normal text-[var(--text-muted)]">
          — {hint}
        </span>
      )}
    </label>
  );
}
