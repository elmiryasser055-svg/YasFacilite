// frontend/src/hooks/useIpcMutation.ts
// YasFacilite — hook تعديل IPC موقّع الأنواع.
//
// مثال:
//   const createCustomer = useIpcMutation("customers:create", {
//     onSuccess: (data) => {
//       toast.success("تم إنشاء الزبون");
//       invalidateIpcQueryPrefix("customers:search");
//     },
//   });
//   await createCustomer.mutate({ firstName: "..." });

import { useCallback, useRef, useState } from "react";
import { invoke, unwrap, TransportError } from "../lib/transport";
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
}

// ============================================================
// شكل النتيجة
// ============================================================
export interface UseIpcMutationResult<C extends IpcChannel> {
  mutate: (input: IpcInput<C>) => Promise<IpcOutput<C> | undefined>;
  mutateAsync: (input: IpcInput<C>) => Promise<IpcOutput<C>>;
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
    async (input: IpcInput<C>): Promise<IpcOutput<C>> => {
      setIsLoading(true);
      setError(null);
      try {
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const result = await runMutation(channel, input);
            optionsRef.current.onSuccess?.(result, input);
            optionsRef.current.onSettled?.();
            setIsLoading(false);
            return result;
          } catch (err) {
            lastErr = err;
            if (!(err instanceof TransportError)) break;
            await new Promise((r) => setTimeout(r, 200));
          }
        }
        const msg = lastErr instanceof Error ? lastErr.message : "خطأ غير متوقع";
        setError(msg);
        optionsRef.current.onError?.(msg, input);
        optionsRef.current.onSettled?.();
        setIsLoading(false);
        throw lastErr instanceof Error ? lastErr : new Error(msg);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "خطأ غير متوقع";
        setError(msg);
        setIsLoading(false);
        throw err;
      }
    },
    [channel]
  );

  const mutate = useCallback(
    async (input: IpcInput<C>): Promise<IpcOutput<C> | undefined> => {
      try {
        return await mutateAsync(input);
      } catch {
        return undefined;
      }
    },
    [mutateAsync]
  );

  const reset = useCallback(() => {
    setError(null);
    setIsLoading(false);
  }, []);

  return { mutate, mutateAsync, isLoading, error, reset };
}
