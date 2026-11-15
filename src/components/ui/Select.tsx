// frontend/src/components/ui/Select.tsx
// YasFacilite — قائمة منسدلة. تستعمل yc-input مع سهم مخصص.

import { forwardRef } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";

export interface SelectOption {
  value: string | number;
  label: string;
}

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: SelectOption[];
  hasError?: boolean;
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    { className, hasError, options, placeholder, ...rest },
    ref
  ) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          className={cn(
            "yc-input appearance-none cursor-pointer pe-10",
            hasError &&
              "!border-[var(--color-danger-500)] focus:!border-[var(--color-danger-500)]",
            className
          )}
          {...rest}
        >
          {placeholder !== undefined && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute inset-y-0 inline-end-0 my-auto h-4 w-4 pe-3 text-[var(--text-muted)]" />
      </div>
    );
  }
);

Select.displayName = "Select";
