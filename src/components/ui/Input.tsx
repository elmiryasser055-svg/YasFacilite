// frontend/src/components/ui/Input.tsx
// YasFacilite — حقل إدخال نصي يستعمل yc-input من globals.css.

import { forwardRef } from "react";
import { cn } from "../../lib/cn";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { className, hasError, leftIcon, rightIcon, ...rest },
    ref
  ) => {
    if (leftIcon || rightIcon) {
      return (
        <div className="relative w-full">
          {leftIcon && (
            <span className="pointer-events-none absolute inset-y-0 inline-start-0 flex items-center ps-3 text-[var(--text-muted)]">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            className={cn(
              "yc-input",
              leftIcon && "ps-10",
              rightIcon && "pe-10",
              hasError &&
                "!border-[var(--color-danger-500)] focus:!border-[var(--color-danger-500)] focus:!shadow-[0_0_0_3px_rgb(229_56_59_/_0.20)]",
              className
            )}
            {...rest}
          />
          {rightIcon && (
            <span className="absolute inset-y-0 inline-end-0 flex items-center pe-3 text-[var(--text-muted)]">
              {rightIcon}
            </span>
          )}
        </div>
      );
    }
    return (
      <input
        ref={ref}
        className={cn(
          "yc-input",
          hasError &&
            "!border-[var(--color-danger-500)] focus:!border-[var(--color-danger-500)] focus:!shadow-[0_0_0_3px_rgb(229_56_59_/_0.20)]",
          className
        )}
        {...rest}
      />
    );
  }
);

Input.displayName = "Input";
