// frontend/src/components/ui/Badge.tsx
// YasFacilite — شارة حالة. تستعمل yc-badge-* من globals.css.
//
// تحسينات Framer Motion:
//   - motion.span مع fadeInScale عند الظهور (خفيف جدًا — 0.96 → 1).
//   - احترام prefers-reduced-motion.

import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import {
  fadeInScale,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

export type BadgeColor =
  | "blue"
  | "green"
  | "red"
  | "amber"
  | "coral";

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  color?: BadgeColor;
}

const COLOR_CLASS: Record<BadgeColor, string> = {
  blue: "yc-badge-blue",
  green: "yc-badge-green",
  red: "yc-badge-red",
  amber: "yc-badge-amber",
  coral: "yc-badge-coral",
};

export function Badge({
  color = "blue",
  className,
  children,
  ...rest
}: BadgeProps) {
  const reduced = usePrefersReducedMotion();
  const variants = motionOrStatic(fadeInScale, reduced);

  return (
    <motion.span
      variants={variants}
      initial="hidden"
      animate="show"
      className={cn("yc-badge", COLOR_CLASS[color], className)}
      {...rest}
    >
      {children}
    </motion.span>
  );
}
