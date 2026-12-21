// frontend/src/components/print/StopPrelevementCompose.tsx
// YasFacilite — توقيف الاقتطاع / الخطوة 2: اختيار العقد + الرسالة + الطباعة.
//
// مكوّن مستقل (تقسيم مكوّنات صفحة الطباعة):
//   • بيانات المُرسِل تُعبّأ تلقائيًا من إعدادات المتجر (settings:getAll:
//     store.name / store.ccp / store.ccpKey / store.phone / store.address)
//     وتُحفظ محليًا (localStorage) حتى لا يعيد صاحب المحل كتابتها كل مرة.
//   • لكل زبون مختار: قائمة عقوده (جُلبت في useStopPrelevement من
//     payments:getCustomerContracts) ليختار «العقد المراد إيقافه» —
//     والدفع المتبقي على العقد المختار يظهر كـ Montant mensuel في جدول
//     الرسالة (قابل للتعديل اليدوي قبل الطباعة).
//   • التعليم التلقائي: عند الطباعة تُعلَّم كل أقساط العقود المختارة
//     المعلّقة (pending) كـ «متوقفة» (debits:updateStatus) فتختفي من
//     دورة الاقتطاع الشهرية ومن تصدير ETAT BALAYAGE، مع إبطال الكاش
//     لتتحدث شاشات الاقتطاعات والتقارير فورًا.
//   • المعاينة المصغّرة على الشاشة + نسخة الطباعة داخل .sp-print-portal
//     (StopPrelevementPrintPortal) — الطباعة عبر window.print() مباشرة؛
//     قواعد @media print المنسّقة مع PrelevementForm.css تُخفي كل ما
//     عدا البوابة النشطة، و@page portrait تُحقن ديناميكيًا في البوابة.

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { AlertTriangle, Ban, Check, Printer, X } from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  Input,
  Skeleton,
} from "../ui";
import { invalidateAllIpcQueries, useIpcQuery } from "../../hooks";
import { invoke, unwrap } from "../../lib/transport";
import { formatDzdInt } from "../../lib/format";
import type { IpcResult, Installment, SuccessResult } from "../../types";
import {
  StopPrelevementLetter,
  StopPrelevementPrintPortal,
} from "./StopPrelevementLetter";
import type { StopPrelevementData } from "./StopPrelevementLetter";
import type { StopPrelevementController } from "./useStopPrelevement";

// ============================================================
// بيانات المُرسِل — تُحفظ محليًا (بلا التاريخ: دائمًا اليوم عند الفتح)
// ============================================================
interface StopLetterHeader {
  expediteur: string;
  activite: string;
  compteCcp: string;
  telephone: string;
  ville: string;
  date: string;
}

const HEADER_LS_KEY = "yasfacilite.stopLetter.header";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function loadHeaderPrefs(): StopLetterHeader {
  try {
    const raw = localStorage.getItem(HEADER_LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<StopLetterHeader>) : {};
    return {
      expediteur: typeof parsed.expediteur === "string" ? parsed.expediteur : "",
      activite: typeof parsed.activite === "string" ? parsed.activite : "",
      compteCcp: typeof parsed.compteCcp === "string" ? parsed.compteCcp : "",
      telephone: typeof parsed.telephone === "string" ? parsed.telephone : "",
      ville: typeof parsed.ville === "string" ? parsed.ville : "",
      date: todayStr(), // التاريخ دائمًا اليوم عند الفتح — قابل للتعديل
    };
  } catch {
    return {
      expediteur: "",
      activite: "",
      compteCcp: "",
      telephone: "",
      ville: "",
      date: todayStr(),
    };
  }
}

function saveHeaderPrefs(h: StopLetterHeader): void {
  try {
    localStorage.setItem(
      HEADER_LS_KEY,
      JSON.stringify({
        expediteur: h.expediteur,
        activite: h.activite,
        compteCcp: h.compteCcp,
        telephone: h.telephone,
        ville: h.ville,
      })
    );
  } catch {
    // تجاهل — التخزين المحلي قد يكون معطّلًا
  }
}

// ============================================================
// الخطوة 2: الرسالة والطباعة
// ============================================================
export function StopPrelevementCompose({
  ctrl,
}: {
  ctrl: StopPrelevementController;
}) {
  const { t } = useTranslation();

  // بيانات المُرسِل — محفوظة محليًا وتُعبّأ من إعدادات المتجر عند أول استعمال
  const [header, setHeader] = useState<StopLetterHeader>(loadHeaderPrefs);
  const settingsQuery = useIpcQuery("settings:getAll", undefined, {
    cacheKey: "print:stop-letter-settings",
  });
  const hydratedRef = useRef(false);

  // حفظ تلقائي عند كل تعديل
  useEffect(() => {
    saveHeaderPrefs(header);
  }, [header]);

  // التعبئة الأولى من إعدادات المتجر — فقط للحقول التي لم يخصصها المستخدم
  useEffect(() => {
    const s = settingsQuery.data;
    if (!s || hydratedRef.current) return;
    hydratedRef.current = true;
    const storeCcp = (s["store.ccp"] ?? "").trim();
    const storeCcpKey = (s["store.ccpKey"] ?? "").trim();
    setHeader((prev) => ({
      expediteur: prev.expediteur.trim() || (s["store.name"] ?? "").trim(),
      activite: prev.activite, // لا يوجد مفتاح نشاط في الإعدادات — إدخال يدوي
      compteCcp:
        prev.compteCcp.trim() ||
        (storeCcp ? `${storeCcp}/${storeCcpKey}` : ""),
      telephone: prev.telephone.trim() || (s["store.phone"] ?? "").trim(),
      ville: prev.ville.trim() || (s["store.address"] ?? "").trim(),
      date: prev.date,
    }));
  }, [settingsQuery.data]);

  const setField = (key: keyof StopLetterHeader, value: string) =>
    setHeader((prev) => ({ ...prev, [key]: value }));

  // جدول الرسالة — الحساب / المفتاح / الاسم واللقب / الدفع المتبقي (قابل للتعديل)
  const rows = useMemo(
    () =>
      ctrl.customers.map((c) => ({
        customer: c,
        montant: Math.max(0, Math.round(ctrl.montants[c.id] ?? 0)),
      })),
    [ctrl.customers, ctrl.montants]
  );

  const zeroRows = rows.filter((r) => r.montant <= 0).length;
  const total = rows.reduce((sum, r) => sum + r.montant, 0);

  const letterData: StopPrelevementData = useMemo(
    () => ({
      expediteur: header.expediteur,
      activite: header.activite.trim() || undefined,
      compteCcp: header.compteCcp,
      telephone: header.telephone,
      ville: header.ville,
      date: header.date,
      rows: rows.map((r) => ({
        compteA: r.customer.ccp,
        cle: r.customer.ccpKey,
        nom: r.customer.lastName,
        prenom: r.customer.firstName,
        montant: r.montant,
      })),
      showSignature: true,
    }),
    [header, rows]
  );

  // ===== التعليم التلقائي للأقساط كـ «متوقفة» عند الطباعة =====
  // تأكيد قبل التنفيذ (عملية تعدّل قاعدة البيانات) ثم تعليم كل الأقساط
  // المعلّقة للعقود المختارة ثم الطباعة. التعليم قابل لإعادة المحاولة
  // بأمان: القسط المعلَّم مسبقًا لم يعد pending فلن يُلمس مرتين.
  const [markConfirmOpen, setMarkConfirmOpen] = useState(false);
  const [marking, setMarking] = useState(false);

  async function markStoppedAndPrint() {
    setMarkConfirmOpen(false);
    setMarking(true);
    try {
      let totalMarked = 0;

      for (const c of ctrl.customers) {
        const contractId = ctrl.selectedContracts[c.id];
        if (!contractId) continue; // زبون بلا عقود — لا شيء لتعليمه

        // أقساط العقد المختار (الأصل المقسّم مستبعد في القناة نفسها)
        const raw = (await invoke("contracts:getInstallments", {
          id: contractId,
        })) as IpcResult<Installment[]>;
        const installments = unwrap(raw, "contracts:getInstallments");

        // المعلَّق فقط — المقتطع/المدفوع/مثلّق حالته لا يُلمس
        const pending = installments.filter((i) => i.status === "pending");

        let customerMarked = 0;
        for (const inst of pending) {
          const res = (await invoke("debits:updateStatus", {
            installmentId: inst.id,
            status: "stopped",
          })) as IpcResult<SuccessResult>;
          unwrap(res, "debits:updateStatus");
          customerMarked++;
        }

        ctrl.setMarked(c.id, customerMarked);
        totalMarked += customerMarked;
      }

      // إبطال كل الكاش — شاشة الاقتطاعات/العقود/التقارير تعرض الحالة الجديدة فورًا
      invalidateAllIpcQueries();

      if (totalMarked > 0) {
        toast.success(t("print.stopMarkedToast", { count: totalMarked }));
      }
      window.print();
    } catch (err) {
      // فشل التعليم: لا طباعة — المستخدم يصلح السبب ويعيد المحاولة،
      // والأقساط المعلَّمة قبل الفشل تبقى متوقفة (إعادة المحاولة آمنة).
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`${t("print.stopMarkFailed")}${msg ? ` — ${msg}` : ""}`);
    } finally {
      setMarking(false);
    }
  }

  if (ctrl.customers.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={<Ban className="h-10 w-10" />}
            title={t("print.stopNoSelection")}
            action={
              <Button variant="secondary" size="sm" onClick={ctrl.gotoPick}>
                {t("print.stopBack")}
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* شريط علوي: عودة + عدّاد + الإجمالي + الطباعة */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" onClick={ctrl.gotoPick}>
              {t("print.stopBack")}
            </Button>
            <Badge color="blue">
              {t("print.stopSelectedCount", { count: ctrl.customers.length })}
            </Badge>
            <span className="text-sm text-[var(--text-muted)]">
              {t("print.stopTotal")}: {" "}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {formatDzdInt(total)}
              </strong>
            </span>
          </div>
          <Button
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => setMarkConfirmOpen(true)}
            isLoading={marking}
          >
            {marking ? t("print.stopMarking") : t("print.stopPrint")}
          </Button>
        </CardContent>
      </Card>

      {/* تنبيه مبالغ صفرية — لا يمنع الطباعة (المستخدم قد يريد التعديل ثم الطباعة) */}
      {zeroRows > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t("print.stopZeroMontant")}</span>
        </div>
      )}

      {/* بيانات المُرسِل */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t("print.stopLetterInfo")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("print.stopPersistHint")}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t("print.stopSender")} hint={t("print.stopSenderHint")}>
              <Input
                value={header.expediteur}
                onChange={(e) => setField("expediteur", e.target.value)}
                placeholder="الاسم واللقب"
              />
            </Field>
            <Field label={t("print.stopActivity")} hint={t("print.stopActivityHint")}>
              <Input
                value={header.activite}
                onChange={(e) => setField("activite", e.target.value)}
                placeholder="تجارة عتاد الإعلام الآلي"
              />
            </Field>
            <Field label={t("print.stopAccount")}>
              <Input
                value={header.compteCcp}
                onChange={(e) => setField("compteCcp", e.target.value)}
                dir="ltr"
                className="font-mono tabular-nums"
                placeholder="0021009510/45"
              />
            </Field>
            <Field label={t("print.stopPhone")}>
              <Input
                value={header.telephone}
                onChange={(e) => setField("telephone", e.target.value)}
                dir="ltr"
                className="font-mono tabular-nums"
                placeholder="0660000000"
              />
            </Field>
            <Field label={t("print.stopCity")}>
              <Input
                value={header.ville}
                onChange={(e) => setField("ville", e.target.value)}
                placeholder="بشار"
              />
            </Field>
            <Field label={t("print.stopDate")}>
              <Input
                value={header.date}
                onChange={(e) => setField("date", e.target.value)}
                dir="ltr"
                className="tabular-nums"
                placeholder="2026/12/21"
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      {/* الزبائن والعقود — لكل زبون: العقد المراد إيقافه + الدفع المتبقي */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t("print.stopRowsTitle")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("print.stopMontantHint")}
            </p>
          </div>

          <div className="space-y-3">
            {rows.map(({ customer, montant }) => (
              <StopCustomerRow
                key={customer.id}
                ctrl={ctrl}
                customer={customer}
                montant={montant}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* المعاينة على الشاشة (مصغّرة) — الطباعة تتم من النسخة داخل البوابة */}
      <div className="sp-screen-preview rounded-xl border border-[var(--border)] bg-white p-4">
        <StopPrelevementLetter data={letterData} />
      </div>

      {/* نسخة الطباعة (مخفية على الشاشة، تظهر وحدها عند window.print()) */}
      <StopPrelevementPrintPortal data={letterData} />

      {/* تأكيد التعليم التلقائي قبل الطباعة — خارج بطاقات التصفية/التحويل
          حتى يعمل التثبيت (fixed) بشكل صحيح */}
      <ConfirmDialog
        open={markConfirmOpen}
        title={t("print.stopMarkConfirmTitle")}
        description={t("print.stopMarkConfirmDesc")}
        confirmLabel={t("print.stopPrint")}
        cancelLabel={t("common.cancel")}
        variant="primary"
        isLoading={marking}
        onConfirm={markStoppedAndPrint}
        onCancel={() => setMarkConfirmOpen(false)}
      />
    </div>
  );
}

// ============================================================
// صف زبون: اسمه + عقوده (اختيار العقد المراد إيقافه) + الدفع المتبقي
// ============================================================
function StopCustomerRow({
  ctrl,
  customer,
  montant,
}: {
  ctrl: StopPrelevementController;
  customer: StopPrelevementController["customers"][number];
  montant: number;
}) {
  const { t } = useTranslation();
  const overview = ctrl.overviews[customer.id];
  const contracts = overview?.contracts ?? [];
  const selectedId = ctrl.selectedContracts[customer.id];
  const isLoading = ctrl.loadingIds.includes(customer.id);
  const marked = ctrl.markedCounts[customer.id] ?? 0;

  return (
    <div className="rounded-xl border border-[var(--border)] p-3">
      {/* سطر الزبون */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {customer.lastName} {customer.firstName}
          </p>
          <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-[var(--text-muted)]">
            {customer.ccp} / {customer.ccpKey}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {marked > 0 && (
            <Badge color="green">
              <Check className="me-1 inline h-3 w-3" />
              {t("print.stopMarkedBadge", { count: marked })}
            </Badge>
          )}
          <button
            type="button"
            onClick={() => ctrl.removeCustomer(customer.id)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-hover)] text-[var(--text-muted)] transition-colors hover:bg-[var(--color-danger-500)] hover:text-white"
            aria-label={t("print.stopRemove")}
            title={t("print.stopRemove")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* العقود — اختيار العقد المراد إيقاف اقتطاعه */}
      <div className="mt-3">
        <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
          {t("print.stopChooseContract")}
        </p>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : contracts.length === 0 ? (
          <p className="rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-xs text-[var(--text-muted)]">
            {t("print.stopNoContracts")}
          </p>
        ) : (
          <div
            role="radiogroup"
            aria-label={t("print.stopChooseContract")}
            className="space-y-2"
          >
            {contracts.map((ct) => {
              const selected = ct.id === selectedId;
              const monthly = ct.items
                .filter((it) => it.status === "active")
                .reduce((sum, it) => sum + (it.amount ?? 0), 0);
              return (
                <button
                  key={ct.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => ctrl.selectContract(customer.id, ct.id)}
                  className={cnRow(selected)}
                >
                  <span
                    className={
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 " +
                      (selected
                        ? "border-[var(--color-primary-600)] bg-[var(--color-primary-600)] text-white"
                        : "border-[var(--border)] text-transparent")
                    }
                  >
                    <Check className="h-3 w-3" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]" dir="ltr">
                        {ct.ref}
                      </span>
                      {ct.status !== "active" && (
                        <Badge
                          color={ct.status === "completed" ? "blue" : "red"}
                        >
                          {ct.status === "completed"
                            ? t("contracts.statusCompleted")
                            : t("contracts.statusCancelled")}
                        </Badge>
                      )}
                      <span className="text-xs text-[var(--text-muted)]">
                        {t("print.itemsCount", { count: ct.totals.itemCount })}
                      </span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-[var(--text-muted)]">
                      <span>
                        {t("print.stopContractMonthly")}: {" "}
                        <span className="tabular-nums">
                          {formatDzdInt(monthly)}
                        </span>
                      </span>
                    </span>
                  </span>

                  <span className="shrink-0 text-end">
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t("print.stopContractRemaining")}
                    </span>
                    <span className="block text-sm font-bold tabular-nums text-[var(--color-primary-700)]">
                      {formatDzdInt(ct.totals.remainingAmount)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* الدفع المتبقي — Montant mensuel في جدول الرسالة */}
      <div className="mt-3 flex items-center justify-end gap-2 border-t border-dashed border-[var(--border)] pt-3">
        <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
          {t("print.stopMontant")}
        </span>
        <Input
          type="number"
          min={0}
          step={100}
          value={montant}
          onChange={(e) =>
            ctrl.setMontant(
              customer.id,
              Math.max(0, Math.round(Number(e.target.value) || 0))
            )
          }
          dir="ltr"
          className="w-36 text-start tabular-nums"
        />
      </div>
    </div>
  );
}

// تنسيق صف العقد — مختار/غير مختار
function cnRow(selected: boolean): string {
  return (
    "flex w-full items-center gap-3 rounded-lg border p-3 text-start transition-all " +
    (selected
      ? "border-[var(--color-primary-600)] bg-[var(--color-primary-50)] shadow-[var(--shadow-sm)]"
      : "border-[var(--border)] hover:border-[var(--color-primary-500)] hover:bg-[var(--bg-hover)]")
  );
}

// ============================================================
// حقل مع تسمية وتلميح اختياري
// ============================================================
function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </p>
      {children}
      {hint && (
        <p className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}
