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
//     المستخدم لكل زبون «العقد المراد إيقافه». فشل الجلب يُعلَن بـ toast
//     ويُسمح بإعادة المحاولة عند إعادة اختيار الزبون.
//   • العقد المختار لكل زبون (selectedContracts): يُختار تلقائيًا أول
//     عقد نشط له متبقٍ، ويمكن تغييره من شاشة الرسالة.
//   • مبالغ الرسالة (Montant mensuel): الدفع المتبقي على العقد المختار
//     (totals.remainingAmount — متأخر + قادم غير محصّل)، ويُعاد حسابه
//     عند تغيير العقد، ويمكن تعديله يدويًا قبل الطباعة.
//   • markedCounts: عدد الأقساط التي علّمها التطبيق كـ «متوقفة» لكل زبون
//     عند الطباعة (التعليم الفعلي يجري في StopPrelevementCompose).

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

export interface StopPrelevementController {
  phase: StopPrelevementPhase;
  customers: Customer[];
  overviews: Record<number, CustomerContractsOverview>; // customerId → عقوده وبنوده
  selectedContracts: Record<number, number | null>;     // customerId → العقد المراد إيقافه
  montants: Record<number, number>;                     // customerId → الدفع المتبقي (Montant mensuel)
  loadingIds: number[];                                 // زبائن قيد جلب عقودهم
  markedCounts: Record<number, number>;                 // customerId → أقساط علّمت «متوقفة»
  toggleCustomer: (c: Customer) => void;
  removeCustomer: (id: number) => void;
  clearCustomers: () => void;
  setMontant: (id: number, value: number) => void;
  selectContract: (customerId: number, contractId: number) => void;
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
    Record<number, number | null>
  >({});
  const [montants, setMontants] = useState<Record<number, number>>({});
  const [loadingIds, setLoadingIds] = useState<number[]>([]);
  const [markedCounts, setMarkedCounts] = useState<Record<number, number>>({});

  // من جُلبت عقوده / من عدّل مبلغه يدويًا — مراجع حتى لا تتكرر الجلبات
  // ولا تُكسر تعديلات المستخدم عند اكتمال جلب متأخر.
  const fetchedRef = useRef<Set<number>>(new Set());
  const editedRef = useRef<Set<number>>(new Set());

  const removeCustomer = (id: number) => {
    // تحديث وظيفي — آمن حتى مع مرجع customers قديم من إغلاق سابق
    setCustomers((prev) => prev.filter((x) => x.id !== id));
    fetchedRef.current.delete(id);
    editedRef.current.delete(id);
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
    // إضافة وظيفية مع فحص داخل الإضافة — النقرات المتتالية السريعة
    // في الاختيار المتعدد لا تُضيف الزبون مرتين ولو كان مرجع customers
    // في الإغلاق قديمًا (نفس دفعة rendering)
    setCustomers((prev) =>
      prev.some((x) => x.id === c.id) ? prev : [...prev, c]
    );
    // مبلغ ابتدائي 0 حتى يصل الجلب — الصف يعرض مؤشر تحميل في هذه الأثناء
    setMontants((prev) => (c.id in prev ? prev : { ...prev, [c.id]: 0 }));
  };

  const clearCustomers = () => {
    setCustomers([]);
    fetchedRef.current.clear();
    editedRef.current.clear();
    setOverviews({});
    setSelectedContracts({});
    setMarkedCounts({});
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

  // اختيار العقد المراد إيقاف اقتطاعه — المبلغ (Montant mensuel) يعاد
  // حسابه من الدفع المتبقي على العقد المختار (يتجاوز أي تعديل يدوي سابق:
  // الاختيار الصريح للعقد يحدد المبلغ الجديد).
  const selectContract = (customerId: number, contractId: number) => {
    setSelectedContracts((prev) => ({ ...prev, [customerId]: contractId }));
    editedRef.current.delete(customerId);
    const contract = overviews[customerId]?.contracts.find(
      (ct) => ct.id === contractId
    );
    setMontants((prev) => ({
      ...prev,
      [customerId]: Math.max(0, Math.round(contract?.totals.remainingAmount ?? 0)),
    }));
  };

  const setMarked = (customerId: number, count: number) => {
    setMarkedCounts((prev) => ({ ...prev, [customerId]: count }));
  };

  // جلب عقود الزبائن المختارين تلقائيًا — تسلسلي (IPC خفيف على SQLite)
  // مع حماية من الإلغاء عند تغيّر الاختيار. لكل زبون: تخزين النظرة
  // (العقد + المتبقي) واختيار العقد الافتراضي وتعبئة المبلغ من متبقيه.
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

          setOverviews((prev) => ({ ...prev, [c.id]: data }));

          const def = pickDefaultContract(data);
          setSelectedContracts((prev) => ({
            ...prev,
            [c.id]: def ? def.id : null,
          }));

          // المبلغ = الدفع المتبقي على العقد الافتراضي — إلا إن كان
          // المستخدم قد عدّله يدويًا قبل اكتمال الجلب (نادرًا).
          const defMontant = def
            ? Math.max(0, Math.round(def.totals.remainingAmount))
            : 0;
          if (!editedRef.current.has(c.id)) {
            setMontants((prev) => ({ ...prev, [c.id]: defMontant }));
          }
        } catch {
          // فشل الجلب يُعلَن ولا يُبتلع صامتًا — العقود تبقى فارغة والمبلغ
          // 0 قابل للتعديل اليدوي، ويُحذف الزبون من «المُجلَب» حتى تتم
          // إعادة المحاولة عند إزالته وإعادة اختياره.
          if (cancelled) return;
          fetchedRef.current.delete(c.id);
          toast.error(
            t("print.stopFetchFailed", {
              name: `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim(),
            })
          );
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
    overviews,
    selectedContracts,
    montants,
    loadingIds,
    markedCounts,
    toggleCustomer,
    removeCustomer,
    clearCustomers,
    setMontant,
    selectContract,
    setMarked,
    gotoCompose,
    gotoPick,
  };
}
