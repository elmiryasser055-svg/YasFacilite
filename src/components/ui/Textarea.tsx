// frontend/src/components/ui/Textarea.tsx
// YasFacilite — حقل نص متعدد الأسطر.

import { forwardRef } from "react";
import { cn } from "../../lib/cn";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError, rows = 4, ...rest }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          "yc-input resize-y min-h-[80px]",
          hasError &&
            "!border-[var(--color-danger-500)] focus:!border-[var(--color-danger-500)] focus:!shadow-[0_0_0_3px_rgb(229_56_59_/_0.20)]",
          className
        )}
        {...rest}
      />
    );
  }
);

Textarea.displayName = "Textarea";
