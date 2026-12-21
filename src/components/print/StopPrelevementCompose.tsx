// frontend/src/components/print/StopPrelevementCompose.tsx
// YasFacilite — توقيف الاقتطاع / الخطوة 2: بيانات الرسالة + الجدول + المعاينة + الطباعة.
//
// مكوّن مستقل (تقسيم مكوّنات صفحة الطباعة):
//   • بيانات المُرسِل تُعبّأ تلقائيًا من إعدادات المتجر (settings:getAll:
//     store.name / store.ccp / store.ccpKey / store.phone / store.address)
//     وتُحفظ محليًا (localStorage) حتى لا يعيد صاحب المحل كتابتها كل مرة.
//   • مبالغ الاقتطاع (MontantVo) جُلبت مسبقًا في useStopPrelevement من
//     payments:getCustomerContracts (مجموع أقساط البنود النشطة) ويمكن
//     تعديل كل سطر يدويًا قبل الطباعة.
//   • المعاينة المصغّرة على الشاشة + نسخة الطباعة داخل .sp-print-portal
//     (StopPrelevementPrintPortal) — الطباعة عبر window.print() مباشرة؛
//     قواعد @media print المنسّقة مع PrelevementForm.css تُخفي كل ما
//     عدا البوابة النشطة، و@page portrait تُحقن ديناميكيًا في البوابة.

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Ban, Printer, X } from "lucide-react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Spinner,
} from "../../ui";
import { useIpcQuery } from "../../hooks";
import { formatDzdInt } from "../../lib/format";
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

  // جدول الرسالة — الحساب / المفتاح / الاسم واللقب / المبلغ (قابل للتعديل)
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
              {t("print.stopTotal")}:{" "}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {formatDzdInt(total)}
              </strong>
            </span>
          </div>
          <Button
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            {t("print.stopPrint")}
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

      {/* جدول الزبائن — المبالغ قابلة للتعديل قبل الطباعة */}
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

          <div className="space-y-2">
            {rows.map(({ customer, montant }) => (
              <div
                key={customer.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {customer.lastName} {customer.firstName}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {customer.ccp} / {customer.ccpKey}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {ctrl.loadingIds.includes(customer.id) ? (
                    <Spinner size="sm" />
                  ) : (
                    <>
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
                    </>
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
    </div>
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
