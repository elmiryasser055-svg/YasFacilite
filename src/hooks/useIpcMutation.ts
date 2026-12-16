// frontend/src/hooks/useIpcMutation.ts
// YasFacilite — hook تعديل IPC موقّع الأنواع.
//
// إدارة الحالة تلقائية: بعد نجاح أي تعديل يُبطل الكاش كله ويُبلغ كل
// المكوّنات المركّبة (useIpcQuery) لتعيد الجلب فورًا — لا حاجة لتعداد
// بادئات يدويًا ولا reload. للتحكم: invalidate: false (تعطيل) أو
// invalidate: ["customers:"] (بادئات محددة).
//
// مثال:
//   const createCustomer = useIpcMutation("customers:create", {
//     onSuccess: (data) => {
//       toast.success("تم إنشاء الزبون");
//       // الإبطال والتحديث حدثا تلقائيًا — لا شيء إضافي مطلوب
//     },
//   });
//   await createCustomer.mutate({ firstName: "..." });

import { useCallback, useRef, useState } from "react";
import { invoke, unwrap, TransportError } from "../lib/transport";
import {
  handleUnauthorizedIfNeeded,
  handleStaleStoreIfNeeded,
} from "../lib/ipcSessionGuard";
import {
  invalidateAllIpcQueries,
  invalidateIpcQueryPrefix,
} from "./useIpcQuery";
import type { IpcChannel, IpcInput, IpcOutput } from "../types/ipc";
import type { IpcResult } from "../types";

// ============================================================
// خيارات الـ mutation
// ============================================================
export interface UseIpcMutationOptions<C extends IpcChannel> {
  // يُستدعى بعد النجاح (data = IpcOutput<C>).
  onSuccess?: (data: IpcOutput<C>, input: IpcInput<C>) => void;
  // يُستدعى بعد الفشل (error = رسالة).
  onError?: (error: string, input: IpcInput<C>) => void;
  // يُستدعى في كلتا الحالتين.
  onSettled?: () => void;
  // إبطال الكاش بعد نجاح التعديل (state management تلقائي):
  //   undefined/true (الافتراضي) — إبطال كل الكاش + إبلاغ كل المكوّنات
  //     المركّبة لتحديث الشاشات المفتوحة فورًا (بلا reload ولا إعادة mount).
  //   مصفوفة بادئات — إبطال محصور في هذه البادئات (مثل ["customers:"]).
  //   false — بلا إبطال (لمعاملات لا تمس قاعدة البيانات).
  invalidate?: boolean | string[];
}

// ============================================================
// شكل النتيجة
// ============================================================
export interface UseIpcMutationResult<C extends IpcChannel> {
  // mutateAsync يُرجع undefined عند الفشل (لا يرمي) — onError يكفي للتنبيه.
  // هذا لتفادي Uncaught (in promise) في المستدعين الذين لا يلتقطون.
  mutate: (input: IpcInput<C>) => Promise<IpcOutput<C> | undefined>;
  mutateAsync: (input: IpcInput<C>) => Promise<IpcOutput<C> | undefined>;
  isLoading: boolean;
  error: string | null;
  reset: () => void;
}

// ============================================================
// تنفيذ IPC مع unwrap
// ============================================================
async function runMutation<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>
): Promise<IpcOutput<C>> {
  const raw = (await invoke(channel, input)) as IpcResult<IpcOutput<C>>;
  return unwrap(raw, channel);
}

// ============================================================
// الـ hook
// ============================================================
export function useIpcMutation<C extends IpcChannel>(
  channel: C,
  options: UseIpcMutationOptions<C> = {}
): UseIpcMutationResult<C> {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const mutateAsync = useCallback(
    async (input: IpcInput<C>): Promise<IpcOutput<C> | undefined> => {
      setIsLoading(true);
      setError(null);
      let lastErr: unknown;
      // إعادة محاولة واحدة عند TransportError (مثل React Query).
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const result = await runMutation(channel, input);
          // إبطال الكاش تلقائيًا بعد كل تعديل ناجح — قبل onSuccess حتى يرى
          // المكوّن الحالة المحدثة في أي setState يليه. الافتراضي: الكاش
          // كله — أي تعديل في قاعدة البيانات ينعكس فورًا على كل الشاشات
          // المفتوحة (الاستعلامات المركّبة تعيد الجلب عبر طبقة الاشتراك).
          const invalidate = optionsRef.current.invalidate;
          if (invalidate === false) {
            // بلا إبطال — معاملة لا تمس قاعدة البيانات
          } else if (Array.isArray(invalidate)) {
            for (const prefix of invalidate) invalidateIpcQueryPrefix(prefix);
          } else {
            invalidateAllIpcQueries();
          }
          optionsRef.current.onSuccess?.(result, input);
          optionsRef.current.onSettled?.();
          setIsLoading(false);
          return result;
        } catch (err) {
          lastErr = err;
          if (!(err instanceof TransportError)) break;
          if (attempt === 0) await new Promise((r) => setTimeout(r, 200));
        }
      }
      // وصلنا هنا = فشل بعد المحاولات. نعالج الخطأ دون re-throw
      // (المستدعون لا يلتقطون → re-throw يصبح Uncaught (in promise)).
      const msg = lastErr instanceof Error ? lastErr.message : "خطأ غير متوقع";
      // معالج 401/جلسة عالقة: لو unauthorized أو storeId عالق، امسح الجلسة
      // ووجّه لـ /login. لا نُظهر toast (المستخدم سيُوجّه).
      if (handleUnauthorizedIfNeeded(msg) || handleStaleStoreIfNeeded(msg)) {
        optionsRef.current.onSettled?.();
        setIsLoading(false);
        return undefined;
      }
      setError(msg);
      optionsRef.current.onError?.(msg, input);
      optionsRef.current.onSettled?.();
      setIsLoading(false);
      return undefined;
    },
    [channel]
  );

  const mutate = useCallback(
    async (input: IpcInput<C>): Promise<IpcOutput<C> | undefined> => {
      return mutateAsync(input);
    },
    [mutateAsync]
  );

  const reset = useCallback(() => {
    setError(null);
    setIsLoading(false);
  }, []);

  return { mutate, mutateAsync, isLoading, error, reset };
}
