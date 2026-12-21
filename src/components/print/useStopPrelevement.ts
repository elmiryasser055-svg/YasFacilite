// frontend/src/components/print/useStopPrelevement.ts
// YasFacilite — حالة وضع «رسالة توقيف الاقتطاع» في صفحة الطباعة.
//
// تُستدعى مرة واحدة في PrintPage (وليس داخل مكوّنات التبويب) حتى تبقى
// حالة الاختيار والمبالغ محفوظة عند التبديل بين تبويبي الصفحة.
//
// مسؤولياتها:
//   • الزبائن المختارون (اختيار متعدد) + مرحلة التدفق (اختيار ← رسالة).
//   • عقود كل زبون (overviews): تُجلب تلقائيًا من payments:getCustomerContracts
//     (المدخل { customerId } — مخطط backend يرفض { id } ويُبتلع الخطأ
//     صامتًا فتبقى العقود فارغة رغم وجودها) عند اختيار الزبون — ليختار
//     المستخدم «العقود المراد إيقافها». فشل الجلب يُعلَن بـ toast
//     ويُسمح بإعادة المحاولة عند إعادة اختيار الزبون.
//   • العقود المختارة لكل زبون (selectedContracts): اختيار متعدد — عدة
//     عقود لنفس الزبون تُوقَف معًا، وكل عقد مختار يصبح صفًا مستقلًا في
//     جدول الرسالة برقم العقد (ref) ودفعه المتبقي. يُختار تلقائيًا العقد
//     الافتراضي (أول عقد نشط له متبقٍ) ويمكن إضافة/إزالة عقود أخرى من
//     شاشة الرسالة (مربعات اختيار checkbox حقيقية + زر «تحديد كل العقود»
//     عبر setCustomerContracts).
//   • مبالغ الرسالة (Montant mensuel): الدفع المتبقي لكل عقد مختار
//     (totals.remainingAmount) — بمفتاح ct:<contractId>؛ وللزبون بلا
//     عقود مختارة صف يدوي بمفتاح cu:<customerId>. المبالغ تُهيَّأ عند
//     الاختيار فقط (لا يُكتب فوق تعديل يدوي سابق) وتُنظّف مفاتيحها عند
//     إزالة الزبون.
//   • markedCounts: عدد الأقساط التي علّمها التطبيق كـ «متوقفة» لكل زبون
//     عند الطباعة (التعليم الفعلي يجري في StopPrelevementCompose — كل
//     العقود المختارة للزبون تُعلَّم معًا).

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { invoke, unwrap } from "../../lib/transport";
import type {
  Customer,
  CustomerContractsOverview,
  ContractOverview,
  IpcInput,
  IpcResult,
} from "../../types";

export type StopPrelevementPhase = "pick" | "compose";

// مفاتيح مبالغ جدول الرسالة (Montant mensuel):
//   ct:<contractId> — صف عقد مختار (المبلغ من الدفع المتبقي على العقد)
//   cu:<customerId> — صف يدوي لزبون بلا عقود مختارة
export const ctMontantKey = (contractId: number): string => `ct:${contractId}`;
export const cuMontantKey = (customerId: number): string => `cu:${customerId}`;

export interface StopPrelevementController {
  phase: StopPrelevementPhase;
  customers: Customer[];
  overviews: Record<number, CustomerContractsOverview>; // customerId → عقوده وبنوده
  selectedContracts: Record<number, number[]>;          // customerId → العقود المراد إيقافها (عدة عقود)
  montants: Record<string, number>;                     // مفتاح الصف (ct:/cu:) → الدفع المتبقي (Montant mensuel)
  loadingIds: number[];                                 // زبائن قيد جلب عقودهم
  markedCounts: Record<number, number>;                 // customerId → أقساط علّمت «متوقفة»
  toggleCustomer: (c: Customer) => void;
  removeCustomer: (id: number) => void;
  clearCustomers: () => void;
  setMontant: (key: string, value: number) => void;
  toggleContract: (customerId: number, contractId: number) => void;
  setCustomerContracts: (customerId: number, contractIds: number[]) => void;
  setMarked: (customerId: number, count: number) => void;
  gotoCompose: () => void;
  gotoPick: () => void;
}

// العقد الافتراضي عند جلب العقود: أول عقد نشط له متبقٍ > 0 — وإلا أول
// عقد له متبقٍ > 0 — وإلا أول عقد — وإلا null (زبون بلا عقود: مبلغ يدوي).
function pickDefaultContract(
  overview: CustomerContractsOverview
): ContractOverview | null {
  const contracts = overview.contracts;
  if (contracts.length === 0) return null;
  const active = contracts.filter((ct) => ct.status === "active");
  const withRemaining = (list: ContractOverview[]) =>
    list.find((ct) => ct.totals.remainingAmount > 0) ?? null;
  return (
    withRemaining(active) ??
    withRemaining(contracts) ??
    active[0] ??
    contracts[0]
  );
}

export function useStopPrelevement(): StopPrelevementController {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<StopPrelevementPhase>("pick");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [overviews, setOverviews] = useState<
    Record<number, CustomerContractsOverview>
  >({});
  const [selectedContracts, setSelectedContracts] = useState<
    Record<number, number[]>
  >({});
  const [montants, setMontants] = useState<Record<string, number>>({});
  const [loadingIds, setLoadingIds] = useState<number[]>([]);
  const [markedCounts, setMarkedCounts] = useState<Record<number, number>>({});

  // مراجع موازية للحالة — تُستعمل داخل الدوال لتجنّب الإغلاقات القديمة:
  //   fetchedRef: من جُلبت عقوده (الجلب مرة واحدة لكل اختيار)؛
  //   overviewsRef: نظرة عقود كل زبون (لتنظيف مفاتيح مبالغه عند الإزالة).
  const fetchedRef = useRef<Set<number>>(new Set());
  const overviewsRef = useRef<Record<number, CustomerContractsOverview>>({});

  const removeCustomer = (id: number) => {
    // تحديث وظيفي — آمن حتى مع مرجع customers قديم من إغلاق سابق
    setCustomers((prev) => prev.filter((x) => x.id !== id));
    fetchedRef.current.delete(id);

    // تنظيف مرجع العقود — مفاتيح صفوف مبالغه (اليدوي + عقوده المختارة)
    const removed = overviewsRef.current[id];
    const nextOverviewRef = { ...overviewsRef.current };
    delete nextOverviewRef[id];
    overviewsRef.current = nextOverviewRef;

    setOverviews((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSelectedContracts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setMarkedCounts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setLoadingIds((prev) => prev.filter((x) => x !== id));

    setMontants((prev) => {
      const keys = [
        cuMontantKey(id),
        ...(removed?.contracts ?? []).map((ct) => ctMontantKey(ct.id)),
      ];
      if (!keys.some((k) => k in prev)) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  };

  const toggleCustomer = (c: Customer) => {
    const exists = customers.some((x) => x.id === c.id);
    if (exists) {
      removeCustomer(c.id);
      return;
    }
    // إضافة وظيفية مع فحص داخل الإضافة — النقرات المتتالية السريعة
    // في الاختيار المتعدد لا تُضيف الزبون مرتين ولو كان مرجع customers
    // في الإغلاق قديمًا (نفس دفعة rendering)
    setCustomers((prev) =>
      prev.some((x) => x.id === c.id) ? prev : [...prev, c]
    );
    // صف يدوي ابتدائي (قبل وصول الجلب أو للزبون بلا عقود) — مبلغ 0،
    // ويستبدل بصفوف العقود فور وصول الجلب واختيار العقد الافتراضي.
    setMontants((prev) =>
      cuMontantKey(c.id) in prev ? prev : { ...prev, [cuMontantKey(c.id)]: 0 }
    );
  };

  const clearCustomers = () => {
    setCustomers([]);
    fetchedRef.current.clear();
    overviewsRef.current = {};
    setOverviews({});
    setSelectedContracts({});
    setMarkedCounts({});
    setMontants({});
    setLoadingIds([]);
  };

  const setMontant = (key: string, value: number) => {
    setMontants((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.round(value || 0)),
    }));
  };

  // إضافة/إزالة عقد من «العقود المراد إيقافها» لزبون — اختيار متعدد:
  // عدة عقود لنفس الزبون تُوقَف معًا وكل عقد يصبح صفًا مستقلًا في جدول
  // الرسالة. عند الإضافة يُهيَّأ مبلغ الصف من الدفع المتبقي على العقد —
  // مرة واحدة فقط فلا يُكتب فوق تعديل يدوي سابق عند إعادة الاختيار
  // (الإزالة تحتفظ بالمبلغ المعدّل حتى لو أُعيد اختيار العقد).
  const toggleContract = (customerId: number, contractId: number) => {
    setSelectedContracts((prev) => {
      const cur = prev[customerId] ?? [];
      const next = cur.includes(contractId)
        ? cur.filter((x) => x !== contractId)
        : [...cur, contractId];
      return { ...prev, [customerId]: next };
    });
    const contract = overviews[customerId]?.contracts.find(
      (ct) => ct.id === contractId
    );
    if (contract) {
      const key = ctMontantKey(contractId);
      const remaining = Math.max(
        0,
        Math.round(contract.totals.remainingAmount)
      );
      setMontants((prev) =>
        key in prev ? prev : { ...prev, [key]: remaining }
      );
    }
  };

  // تحديد مجموعة عقود دفعة واحدة لزبون — زر «تحديد كل العقود» / «إلغاء
  // تحديد الكل» في شاشة الرسالة. المبالغ الجديدة تُهيَّأ من الدفع المتبقي
  // على كل عقد، والمفاتيح الموجودة أصلًا لا تُكتب فوقها فلا يُفقد تعديل
  // يدوي سابق على صفوف بقيت مختارة.
  const setCustomerContracts = (
    customerId: number,
    contractIds: number[]
  ) => {
    setSelectedContracts((prev) => ({ ...prev, [customerId]: contractIds }));
    setMontants((prev) => {
      let next = prev;
      for (const id of contractIds) {
        const key = ctMontantKey(id);
        if (key in next) continue;
        const ct = overviewsRef.current[customerId]?.contracts.find(
          (x) => x.id === id
        );
        if (!ct) continue;
        next = {
          ...next,
          [key]: Math.max(0, Math.round(ct.totals.remainingAmount)),
        };
      }
      return next;
    });
  };

  const setMarked = (customerId: number, count: number) => {
    setMarkedCounts((prev) => ({ ...prev, [customerId]: count }));
  };

  // جلب عقود الزبائن المختارين تلقائيًا — تسلسلي (IPC خفيف على SQLite)
  // مع حماية من الإلغاء عند تغيّر الاختيار. لكل زبون: تخزين النظرة
  // (العقد + المتبقي) واختيار العقد الافتراضي وتعبئة مبلغه من متبقيه.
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
          // ⚠️ المفتاح customerId وليس id — مخطط backend
          // (getCustomerContractsSchema) يرفض { id }، وكان خطأ التحقق
          // يُبتلع في catch أدناه فتبقى العقود فارغة («لا توجد عقود لهذا
          // الزبون») رغم وجودها. النوع من IpcContract يضمن الشكل عند البناء.
          const input: IpcInput<"payments:getCustomerContracts"> = {
            customerId: c.id,
          };
          const raw = (await invoke(
            "payments:getCustomerContracts",
            input
          )) as IpcResult<CustomerContractsOverview>;
          const data = unwrap(raw, "payments:getCustomerContracts");
          if (cancelled) return;

          overviewsRef.current = { ...overviewsRef.current, [c.id]: data };
          setOverviews((prev) => ({ ...prev, [c.id]: data }));

          // اختيار افتراضي: العقد الافتراضي فقط — والمستخدم يضيف/يزيل
          // عقودًا أخرى من شاشة الرسالة (اختيار متعدد لعقود الزبون).
          const def = pickDefaultContract(data);
          setSelectedContracts((prev) => ({
            ...prev,
            [c.id]: def ? [def.id] : [],
          }));

          // مبلغ صف العقد الافتراضي = الدفع المتبقي عليه — يُهيَّأ فقط
          // إن لم يكن المفتاح موجودًا فلا يُكتب فوق تعديل يدوي.
          if (def) {
            const key = ctMontantKey(def.id);
            const defMontant = Math.max(
              0,
              Math.round(def.totals.remainingAmount)
            );
            setMontants((prev) =>
              key in prev ? prev : { ...prev, [key]: defMontant }
            );
          }
        } catch {
          // فشل الجلب يُعلَن ولا يُبتلع صامتًا — العقود تبقى فارغة والصف
          // اليدوي 0 قابل للتعديل، ويُحذف الزبون من «المُجلَب» حتى تتم
          // إعادة المحاولة عند إزالته وإعادة اختياره.
          if (cancelled) return;
          fetchedRef.current.delete(c.id);
          toast.error(
            t("print.stopFetchFailed", {
              name: `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim(),
            })
          );
          setMontants((prev) =>
            cuMontantKey(c.id) in prev
              ? prev
              : { ...prev, [cuMontantKey(c.id)]: 0 }
          );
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
    overviews,
    selectedContracts,
    montants,
    loadingIds,
    markedCounts,
    toggleCustomer,
    removeCustomer,
    clearCustomers,
    setMontant,
    toggleContract,
    setCustomerContracts,
    setMarked,
    gotoCompose,
    gotoPick,
  };
}
