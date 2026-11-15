// frontend/src/components/ui/Skeleton.tsx
// YasFacilite — placeholder رمادي أثناء التحميل.

import { cn } from "../../lib/cn";

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        "animate-pulse-soft rounded-md bg-[var(--bg-hover)]",
        className
      )}
    />
  );
}

// صف جدول وهمي للاستعمال أثناء تحميل DataTable.
export function SkeletonRow({ cols = 5 }: { cols?: number }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="border-b border-[var(--border-light)] px-4 py-3">
          <Skeleton className="h-5 w-full" />
        </td>
      ))}
    </tr>
  );
}
