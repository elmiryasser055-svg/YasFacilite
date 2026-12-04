
import { useCallback, useEffect, useRef, useState } from "react";
import { invoke, unwrap, TransportError } from "../lib/transport";
import type { IpcChannel, IpcInput, IpcOutput } from "../types/ipc";
import type { IpcResult } from "../types";

// ============================================================
// خيارات الـ query
// ============================================================
export interface UseIpcQueryOptions<I> {
  // مفتاح الكاش. إن تكرر عبر components، يُعاد استخدام الكاش.
  cacheKey?: string;

  // مدة صلاحية الكاش (ms). بعدها يُعاد الجلب عند الـ mount. افتراضي 60s.
  staleTime?: number;

  // جلب عند الـ mount. افتراضي true. يُعطّل للـ lazy queries.
  enabled?: boolean;

  // جلب دوري (ms). 0 = معطّل.
  refetchInterval?: number;

  // تخطّي الكاش (جلب دائم). افتراضي false.
  forceFetch?: boolean;
}

// ============================================================
// شكل النتيجة
// ============================================================
export interface UseIpcQueryResult<O> {
  data: O | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  refetch: () => void;
}

// ============================================================
// Cache module-level (يشاركه كل الـ components)
// ============================================================
interface CacheEntry {
  promise: Promise<unknown>;
  data: unknown;
  fetchedAt: number;
}

const cache = new Map<string, CacheEntry>();

// الجلب قيد التنفيذ لكل مفتاح — يمنع الطلبات المزدوجة لنفس المفتاح
// (مثلاً invalidate ثم refetch() صريح داخل نفس onSuccess).
const inflight = new Map<string, Promise<unknown>>();

// ============================================================
// [الإصلاح الجوهري] نظام الإشعار عند الإبطال
// ============================================================
// سابقًا: الإبطال كان يحذف الكاش فقط — لا أحد يخبر الـ queries المركّبة،
// فتبقى بياناتها القديمة في الـ state ولا يظهر الجديد إلا بعد إعادة
// تركيب الصفحة (refresh).
// الآن: كل إبطال يُشعِر كل useIpcQuery مركّب؛ المتأثر يعيد الجلب فورًا.

type InvalidationEvent =
  | { type: "key"; key: string }
  | { type: "prefix"; prefix: string }
  | { type: "all" };

const invalidationListeners = new Set<(e: InvalidationEvent) => void>();

function notifyInvalidation(e: InvalidationEvent): void {
  // Array.from: تحصين ضد تعديل المجموعة أثناء التكرار (إبطال متداخل)
  for (const listener of Array.from(invalidationListeners)) {
    try {
      listener(e);
    } catch {
      /* فشل مكوّن واحد لا يُسقط البقية */
    }
  }
}

function isAffected(key: string, e: InvalidationEvent): boolean {
  if (e.type === "all") return true;
  if (e.type === "key") return key === e.key;
  return key.startsWith(e.prefix);
}

// ============================================================
// تجزئة المفتاح
// ============================================================
function makeKey<C extends IpcChannel>(
  channel: C,
  input: unknown
): string {
  // تجزئة بسيطة: channel + JSON من input.
  try {
    return `${channel}:${JSON.stringify(input ?? null)}`;
  } catch {
    return `${channel}:unstringifiable`;
  }
}

// ============================================================
// تنفيذ IPC مع unwrap IpcResult
// ============================================================
async function runQuery<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>
): Promise<IpcOutput<C>> {
  const raw = (await invoke(channel, input)) as IpcResult<IpcOutput<C>>;
  return unwrap(raw, channel);
}

// ============================================================
// الـ hook
// ============================================================
export function useIpcQuery<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>,
  options: UseIpcQueryOptions<IpcInput<C>> = {}
): UseIpcQueryResult<IpcOutput<C>> {
  const {
    cacheKey,
    staleTime = 60_000,
    enabled = true,
    refetchInterval = 0,
    forceFetch = false,
  } = options;

  const key = cacheKey ?? makeKey(channel, input);

  const [data, setData] = useState<IpcOutput<C> | undefined>(() => {
    if (forceFetch) return undefined;
    const entry = cache.get(key);
    if (entry && Date.now() - entry.fetchedAt < staleTime) {
      return entry.data as IpcOutput<C>;
    }
    return undefined;
  });
  const [isLoading, setIsLoading] = useState<boolean>(
    () => enabled && data === undefined
  );
  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // مرجع لمدخل الـ input حتى لا يُجلب عند كل render بسبب مرجع جديد.
  const inputRef = useRef(input);
  inputRef.current = input;

  // مرجع لآخر مفتاح — يمنع كتابة نتيجة جلب قديم بعد تغيّر المفتاح
  // (مثلاً: بحث سريع يغيّر cacheKey قبل عودة ردّ البحث السابق).
  const latestKeyRef = useRef(key);
  latestKeyRef.current = key;

  const fetch = useCallback(async () => {
    setIsFetching(true);
    try {
      let result: IpcOutput<C>;

      // dedupe: جلب جارٍ لنفس المفتاح → انتظره بدل إطلاق طلب مزدوج.
      // النتيجة تُكتب في الكاش من الجلب الأصلي، وهنا نقرأها للـ state.
      const running = inflight.get(key);
      if (running) {
        result = (await running) as IpcOutput<C>;
      } else {
        const p = (async () => {
          // إعادة محاولة واحدة عند TransportError
          let lastErr: unknown;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              return await runQuery(channel, inputRef.current);
            } catch (err) {
              lastErr = err;
              if (!(err instanceof TransportError)) break;
              // wait 200ms before retry
              await new Promise((r) => setTimeout(r, 200));
            }
          }
          throw lastErr instanceof Error
            ? lastErr
            : new Error("خطأ غير متوقع");
        })();
        inflight.set(key, p);
        try {
          result = await p;
          cache.set(key, {
            promise: Promise.resolve(result),
            data: result,
            fetchedAt: Date.now(),
          });
        } finally {
          inflight.delete(key);
        }
      }

      // المفتاح تغيّر أثناء الجلب؟ لا تكتب شيئًا — الجلب الجديد يتولى الأمر.
      if (latestKeyRef.current !== key) return;
      setData(result);
      setError(null);
      setIsLoading(false);
    } catch (err) {
      if (latestKeyRef.current !== key) return;
      const msg = err instanceof Error ? err.message : "خطأ غير متوقع";
      setError(msg);
      setIsLoading(false);
    } finally {
      if (latestKeyRef.current === key) setIsFetching(false);
    }
  }, [channel, key]);

  // fetch on mount + when key changes
  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    // تحقق من الكاش قبل الجلب
    const entry = cache.get(key);
    if (!forceFetch && entry && Date.now() - entry.fetchedAt < staleTime) {
      setData(entry.data as IpcOutput<C>);
      setIsLoading(false);
      return;
    }
    void fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, forceFetch]);

  // [الإصلاح الجوهري] الإبطال من أي مكوّن → إعادة جلب فورية للمتأثر.
  // بهذا تتحقق دورة "احفظ → invalidate → تحديث لحظي" بدون refetch يدوي
  // ولا refresh — مثل سلوك invalidateQueries في React Query.
  useEffect(() => {
    if (!enabled) return;
    const listener = (e: InvalidationEvent) => {
      if (!isAffected(key, e)) return;
      void fetch();
    };
    invalidationListeners.add(listener);
    return () => {
      invalidationListeners.delete(listener);
    };
  }, [key, enabled, fetch]);

  // refetch interval
  useEffect(() => {
    if (!enabled || refetchInterval <= 0) return;
    const id = setInterval(() => void fetch(), refetchInterval);
    return () => clearInterval(id);
  }, [enabled, refetchInterval, fetch]);

  const refetch = useCallback(() => {
    void fetch();
  }, [fetch]);

  return { data, isLoading, isFetching, error, refetch };
}

// ============================================================
// Helper لتجاوز الكاش (مثلاً بعد mutation)
// ============================================================
export function invalidateIpcQuery(key: string): void {
  cache.delete(key);
  notifyInvalidation({ type: "key", key });
}

export function invalidateAllIpcQueries(): void {
  cache.clear();
  notifyInvalidation({ type: "all" });
}

// invalidate by prefix — مفيد لـ "invalidate customers:*"
export function invalidateIpcQueryPrefix(prefix: string): void {
  for (const k of Array.from(cache.keys())) {
    if (k.startsWith(prefix)) cache.delete(k);
  }
  // يُشعَر دائمًا حتى لو لم يوجد مفتاح مطابق في الكاش — الـ query المركّب
  // المتأثر يعيد الجلب بغضّ النظر عن محتوى الكاش (مثلاً بعد فشل جلب سابق
  // لم يكتب مدخلًا في الكاش).
  notifyInvalidation({ type: "prefix", prefix });
}