// frontend/src/components/print/useStopPrelevement.ts
// YasFacilite — حالة وضع «رسالة توقيف الاقتطاع» في صفحة الطباعة.
//
// تُستدعى مرة واحدة في PrintPage (وليس داخل مكوّنات التبويب) حتى تبقى
// حالة الاختيار والمبالغ محفوظة عند التبديل بين تبويبي الصفحة.
//
// مسؤولياتها:
//   • الزبائن المختارون (اختيار متعدد) + مرحلة التدفق (اختيار ← رسالة).
//   • مبالغ الاقتطاع (MontantVo): تُجلب تلقائيًا لكل زبون من
//     payments:getCustomerContracts — مجموع الأقساط الشهرية للبنود
//     النشطة (status="active") — ويمكن تعديل كل مبلغ يدويًا قبل الطباعة
//     (التعديلات اليدوية لا تُستبدل عند اكتمال الجلب).

import { useEffect, useRef, useState } from "react";
import { invoke, unwrap } from "../../lib/transport";
import type {
  Customer,
  CustomerContractsOverview,
  IpcResult,
} from "../../types";

export type StopPrelevementPhase = "pick" | "compose";

export interface StopPrelevementController {
  phase: StopPrelevementPhase;
  customers: Customer[];
  montants: Record<number, number>; // customerId → المبلغ الشهري
  loadingIds: number[];             // زبائن قيد جلب مبالغهم
  toggleCustomer: (c: Customer) => void;
  removeCustomer: (id: number) => void;
  clearCustomers: () => void;
  setMontant: (id: number, value: number) => void;
  gotoCompose: () => void;
  gotoPick: () => void;
}

export function useStopPrelevement(): StopPrelevementController {
  const [phase, setPhase] = useState<StopPrelevementPhase>("pick");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [montants, setMontants] = useState<Record<number, number>>({});
  const [loadingIds, setLoadingIds] = useState<number[]>([]);

  // من جُلبت مبالغه / من عدّل مبلغه يدويًا — مراجع حتى لا تتكرر الجلبات
  // ولا تُكسر تعديلات المستخدم عند اكتمال جلب متأخر.
  const fetchedRef = useRef<Set<number>>(new Set());
  const editedRef = useRef<Set<number>>(new Set());

  const removeCustomer = (id: number) => {
    setCustomers(customers.filter((x) => x.id !== id));
    fetchedRef.current.delete(id);
    editedRef.current.delete(id);
    setMontants((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setLoadingIds((prev) => prev.filter((x) => x !== id));
  };

  const toggleCustomer = (c: Customer) => {
    const exists = customers.some((x) => x.id === c.id);
    if (exists) {
      removeCustomer(c.id);
      return;
    }
    setCustomers([...customers, c]);
    // مبلغ ابتدائي 0 حتى يصل الجلب — الصف يعرض مؤشر تحميل في هذه الأثناء
    setMontants((prev) => (c.id in prev ? prev : { ...prev, [c.id]: 0 }));
  };

  const clearCustomers = () => {
    setCustomers([]);
    fetchedRef.current.clear();
    editedRef.current.clear();
    setMontants({});
    setLoadingIds([]);
  };

  const setMontant = (id: number, value: number) => {
    editedRef.current.add(id);
    setMontants((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.round(value || 0)),
    }));
  };

  // جلب مبالغ الاقتطاع التلقائية للزبائن المختارين — تسلسلي (IPC خفيف
  // على SQLite) مع حماية من الإلغاء عند تغيّر الاختيار.
  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      for (const c of customers) {
        if (cancelled) return;
        if (fetchedRef.current.has(c.id)) continue;
        fetchedRef.current.add(c.id);
        setLoadingIds((prev) =>
          prev.includes(c.id) ? prev : [...prev, c.id]
        );
        try {
          const raw = (await invoke("payments:getCustomerContracts", {
            id: c.id,
          })) as IpcResult<CustomerContractsOverview>;
          const data = unwrap(raw, "payments:getCustomerContracts");

          // المبلغ الشهري المقتطع = مجموع أقساط البنود النشطة (غير
          // المكتملة/الملغاة) عبر كل عقود الزبون غير المحذوفة.
          const monthly = data.contracts
            .flatMap((ct) => ct.items)
            .filter((it) => it.status === "active")
            .reduce((sum, it) => sum + (it.amount ?? 0), 0);

          if (cancelled) return;
          if (!editedRef.current.has(c.id)) {
            setMontants((prev) => ({ ...prev, [c.id]: monthly }));
          }
        } catch {
          // فشل الجلب: يبقى المبلغ 0 — قابل للتعديل اليدوي قبل الطباعة
          if (cancelled) return;
          if (!editedRef.current.has(c.id)) {
            setMontants((prev) => ({ ...prev, [c.id]: 0 }));
          }
        } finally {
          if (cancelled) return;
          setLoadingIds((prev) => prev.filter((x) => x !== c.id));
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [customers]);

  const gotoCompose = () => {
    if (customers.length > 0) setPhase("compose");
  };

  const gotoPick = () => setPhase("pick");

  return {
    phase,
    customers,
    montants,
    loadingIds,
    toggleCustomer,
    removeCustomer,
    clearCustomers,
    setMontant,
    gotoCompose,
    gotoPick,
  };
}
