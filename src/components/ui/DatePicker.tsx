// frontend/src/components/ui/DatePicker.tsx
// YasFacilite — حقل تاريخ بسيط بصيغة ISO (yyyy-mm-dd).
// يعرض القيمة بصيغة dd/mm/yyyy في الواجهة لكن يخزّن ISO (مطابق للـ backend).

import { forwardRef } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "../../lib/cn";
import { Input } from "./Input";

export interface DatePickerProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  hasError?: boolean;
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  ({ className, hasError, ...rest }, ref) => {
    return (
      <Input
        ref={ref}
        type="date"
        hasError={hasError}
        leftIcon={<CalendarDays className="h-4 w-4" />}
        className={cn(className)}
        {...rest}
      />
    );
  }
);

DatePicker.displayName = "DatePicker";
