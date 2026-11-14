// frontend/src/components/ui/FieldError.tsx
// YasFacilite — رسالة خطأ لحقل النموذج.

import { AlertCircle } from "lucide-react";
import { cn } from "../../lib/cn";

export interface FieldErrorProps {
  error?: string | null;
  className?: string;
}

export function FieldError({ error, className }: FieldErrorProps) {
  if (!error) return null;
  return (
    <p
      className={cn(
        "mt-1.5 flex items-center gap-1 text-xs text-[var(--color-danger-600)]",
        className
      )}
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{error}</span>
    </p>
  );
}
