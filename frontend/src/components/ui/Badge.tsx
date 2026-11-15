// frontend/src/components/ui/Badge.tsx
// YasFacilite — شارة حالة. تستعمل yc-badge-* من globals.css.

import { cn } from "../../lib/cn";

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
  return (
    <span className={cn("yc-badge", COLOR_CLASS[color], className)} {...rest}>
      {children}
    </span>
  );
}
