// frontend/src/components/ui/Spinner.tsx
// YasFacilite — مؤشر تحميل بسيط.

import { Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";

export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE: Record<NonNullable<SpinnerProps["size"]>, string> = {
  sm: "h-3.5 w-3.5",
  md: "h-5 w-5",
  lg: "h-8 w-8",
};

export function Spinner({ size = "md", className }: SpinnerProps) {
  return (
    <Loader2
      className={cn("animate-spin text-[var(--color-primary-500)]", SIZE[size], className)}
    />
  );
}
