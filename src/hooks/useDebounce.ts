// frontend/src/hooks/useDebounce.ts
// YasFacilite — تأخير قيمة (debounce) لتفادي إرسال طلب IPC عند كل ضغطة مفتاح.
//
// مفيد لحقول البحث: نكتب، ننتظر 300ms، ثم نُطلق الـ query.
// الحالة isDebouncing تُميّز "المستخدم يكتب الآن" عن "القيمة ثابتة".

import { useEffect, useState } from "react";

export function useDebounce<T>(value: T, delay = 300): { debounced: T; isDebouncing: boolean } {
  const [debounced, setDebounced] = useState<T>(value);
  const [isDebouncing, setIsDebouncing] = useState(false);

  useEffect(() => {
    setIsDebouncing(true);
    const id = setTimeout(() => {
      setDebounced(value);
      setIsDebouncing(false);
    }, delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return { debounced, isDebouncing };
}
