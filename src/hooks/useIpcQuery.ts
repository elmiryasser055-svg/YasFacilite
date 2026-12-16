// frontend/src/hooks/useIpcQuery.ts
// YasFacilite — hook قراءة IPC موقّع الأنواع.
// يشبه useQuery من React Query لكن خفيف بدون dependency.
//
// ميزات:
//   - typesafe: قناة من IpcContract → Input/Output تلقائيًا.
//   - cache بسيط في الذاكرة (default 60s) لتفادي الطلبات المتكررة.
//   - refetch يدوي + refetchOnMount.
//   - إعادة المحاولة مرة واحدة عند TransportError.
//   - تحديث حيّ (state management): كل استعلام مركّب مسجّل كمستمع على
//     مفتاحه — أي إبطال (بعد mutation مثلًا) يُبلغه فيعيد الجلب فورًا
//     بلا reload ولا إعادة mount (انظر invalidateIpcQuery* أدناه).
//
// مثال:
//   const { data, isLoading, error, refetch } = useIpcQuery(
//     "customers:search",
//     { query: "", page: 1, pageSize: 30 },
//     { cacheKey: "customers:search:" }
//   );

import { useCallback, useEffect, useRef, useState } from "react";
import { invoke, unwrap, TransportError } from "../lib/transport";
import {
  handleUnauthorizedIfNeeded,
  handleStaleStoreIfNeeded,
} from "../lib/ipcSessionGuard";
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

// ============================================================
// طبقة الاشتراك (state management) — الإبطال يُبلغ المكوّنات فورًا
// ============================================================
// قبلها: invalidateIpcQuery* كانت تحذف مدخل الكاش فقط — المكوّن المركّب
// كان يبقى يعرض بياناته القديمة حتى إعادة فتح الصفحة أو reload. الآن كل
// useIpcQuery مركّب يسجّل مستمعًا على مفتاحه، وأي إبطال (مفتاح/بادئة/الكل)
// يُبلغ المستمعين فيعيدون الجلب فورًا — تحديث حيّ لكل الشاشات بعد أي تعديل.
type CacheListener = () => void;

const listeners = new Map<string, Set<CacheListener>>();

function subscribeKey(key: string, fn: CacheListener): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(fn);
  return () => {
    const s = listeners.get(key);
    if (!s) return;
    s.delete(fn);
    if (s.size === 0) listeners.delete(key);
  };
}

function notifyListeners(match: (key: string) => boolean): void {
  for (const [key, set] of listeners) {
    if (!match(key)) continue;
    for (const fn of set) {
      try {
        fn();
      } catch {
        // مستمع ميت (مكوّن في مرحلة إزالة) لا يُعطّل البقية
      }
    }
  }
}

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

  const fetch = useCallback(async () => {
    setIsFetching(true);
    try {
      // إعادة محاولة واحدة عند TransportError
      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const result = await runQuery(channel, inputRef.current);
          cache.set(key, {
            promise: Promise.resolve(result),
            data: result,
            fetchedAt: Date.now(),
          });
          setData(result);
          setError(null);
          setIsLoading(false);
          setIsFetching(false);
          return;
        } catch (err) {
          lastErr = err;
          if (!(err instanceof TransportError)) break;
          // wait 200ms before retry
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      const msg =
        lastErr instanceof Error ? lastErr.message : "خطأ غير متوقع";
      // معالج 401/جلسة عالقة: لو unauthorized أو storeId محذوف، امسح الجلسة
      // ووجّه لـ /login. (نتوقف عن عرض الخطأ لأن المستخدم سيُوجّه تلقائيًا)
      if (handleUnauthorizedIfNeeded(msg) || handleStaleStoreIfNeeded(msg)) {
        setIsLoading(false);
        setIsFetching(false);
        return;
      }
      setError(msg);
      setIsLoading(false);
      setIsFetching(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطأ غير متوقع";
      if (handleUnauthorizedIfNeeded(msg) || handleStaleStoreIfNeeded(msg)) {
        setIsLoading(false);
        setIsFetching(false);
        return;
      }
      setError(msg);
      setIsLoading(false);
      setIsFetching(false);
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

  // refetch interval
  useEffect(() => {
    if (!enabled || refetchInterval <= 0) return;
    const id = setInterval(() => void fetch(), refetchInterval);
    return () => clearInterval(id);
  }, [enabled, refetchInterval, fetch]);

  const refetch = useCallback(() => {
    void fetch();
  }, [fetch]);

  // الاشتراك في إبطال هذا المفتاح — أي mutation يُبطل الكاش (افتراضيًا
  // الكاش كله) يُبلغ هذا المكوّن فيعيد الجلب فورًا دون reload ولا إعادة
  // mount. enabled=false (استعلام مؤجل) لا يُجلب عند الإبلاغ.
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  useEffect(() => {
    return subscribeKey(key, () => {
      if (enabledRef.current) void fetch();
    });
  }, [key, fetch]);

  return { data, isLoading, isFetching, error, refetch };
}

// ============================================================
// Helpers الإبطال — تحذف الكاش وتُبلغ المكوّنات المركّبة فورًا
// (state management: التحديث يصل لكل الشاشات المفتوحة بلا reload)
// ============================================================
// إبطال مفتاح واحد — يُبلغ المستمعين المسجلين على هذا المفتاح تحديدًا.
export function invalidateIpcQuery(key: string): void {
  cache.delete(key);
  notifyListeners((k) => k === key);
}

// إبطال كل الكاش — يُبلغ كل مكوّن مركّب ليعيد جلب بياناته فورًا.
// هذا هو الافتراضي بعد أي mutation ناجحة (انظر useIpcMutation).
export function invalidateAllIpcQueries(): void {
  cache.clear();
  notifyListeners(() => true);
}

// invalidate by prefix — مفيد لـ "invalidate customers:*"
// يُبلغ كل مستمع مفتاحه يبدأ بالبادئة.
export function invalidateIpcQueryPrefix(prefix: string): void {
  for (const k of Array.from(cache.keys())) {
    if (k.startsWith(prefix)) cache.delete(k);
  }
  notifyListeners((k) => k.startsWith(prefix));
}
