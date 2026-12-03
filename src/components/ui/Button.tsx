// frontend/src/components/ui/Button.tsx
// YasFacilite — زر موحّد يستعمل classes من globals.css (yc-btn-*).
// يعمل في RTL/LTR تلقائيًا (gap-2 + flex).
//
// تحسينات Framer Motion:
//   - motion.button بدل button.
//   - whileTap: scale 0.96 (إحساس بالضغط).
//   - whileHover: scale 1.02 (إحساس بالارتفاع).
//   - يُعطّل الحركة عند disabled / isLoading / prefers-reduced-motion.
//   - spinner: نُبقي CSS animate-spin (أداء أفضل من motion).

import { forwardRef } from "react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../lib/animations";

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
    const reduced = usePrefersReducedMotion();
    const interactive = !disabled && !isLoading && !reduced;

    return (
      <motion.button
        ref={ref}
        disabled={disabled || isLoading}
        whileTap={interactive ? { scale: 0.96 } : undefined}
        whileHover={interactive ? { scale: 1.02 } : undefined}
        transition={reduced ? { duration: 0.01 } : { duration: 0.15 }}
        className={cn(
          VARIANT_CLASS[variant],
          SIZE_CLASS[size],
          fullWidth && "w-full",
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
      </motion.button>
    );
  }
);

Button.displayName = "Button";
