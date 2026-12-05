// frontend/src/components/ui/Button.tsx
// YasFacilite — زر موحّد يستعمل classes من globals.css (yc-btn-*).
// يعمل في RTL/LTR تلقائيًا (gap-2 + flex).
//
// ⚡ أداء: button عادي بانتقالات CSS بدل motion.button.
// الجداول تُركِّب عشرات الأزرار (أزرار إجراءات كل صف — شاشة
// الاقتطاعات: 50 صفًا × 3 أزرار = 150 نسخة framer-motion)، وتركيبها
// كان يبطئ ظهور الصفحة. نفس الإحساس البصري عبر CSS:
//   hover:scale-[1.02] + active:scale-[0.96] + transition-transform.
// spinner: نُبقي CSS animate-spin (أداء أفضل من motion).

import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "danger"
  | "success"
  | "warning"
  | "ghost";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "yc-btn-primary",
  secondary: "yc-btn-secondary",
  accent: "yc-btn-accent",
  danger: "yc-btn-danger",
  success: "yc-btn-success",
  warning: "yc-btn-warning",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "!px-3 !py-1.5 !text-xs",
  md: "",
  lg: "!px-7 !py-3 !text-base",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className,
      children,
      disabled,
      ...rest
    },
    ref
  ) => {
    const interactive = !disabled && !isLoading;

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          VARIANT_CLASS[variant],
          SIZE_CLASS[size],
          fullWidth && "w-full",
          // نفس إحساس whileHover/whileTap السابق — بلا تكلفة framer-motion
          interactive &&
            "transition-transform duration-150 hover:scale-[1.02] active:scale-[0.96]",
          className
        )}
        {...rest}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children}
        {!isLoading && rightIcon && (
          <span className="shrink-0">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
