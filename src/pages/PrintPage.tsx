// frontend/src/pages/PrintPage.tsx
// YasFacilite — صفحة الطباعة بوضعين (تبويبان):
//
//   1) نموذج الاقتطاع الرسمي — DEMANDE DE PRELEVEMENT SUR COMPTE CCP:
//      1. CustomerPicker      — بحث الزبائن + فلترة بالفئات المحفوظة
//                               في قاعدة البيانات (categories:list).
//      2. ContractItemPicker  — شريط عقود الزبون + بطاقات البنود
//                               (يُختار أول بند تلقائيًا فتظهر المعاينة).
//      3. PrelevementPreview  — معاينة النموذج + شريط الطباعة.
//
//   2) رسالة توقيف الاقتطاع — طلب موجّه إلى المركز المالي الجهوي لبريد
//      الجزائر لإيقاف اقتطاع زبائن مختارين (بحث بالاسم أو CCP):
//      1. StopPrelevementPicker  — اختيار متعدد للزبائن + فلترة بالفئات.
//      2. StopPrelevementCompose — بيانات الرسالة + جدول المبالغ + الطباعة.
//
// حالة كل وضع تبقى محفوظة عند التبديل بين التبويبين: حالة النموذج الرسمي
// في هذه الصفحة مباشرة، وحالة رسالة التوقيف في useStopPrelevement.
//
// قنوات IPC:
//   - categories:list               → شارات الفلترة (الوضعان)
//   - customers:search              → بحث الزبائن (يدعم فلتر categoryId)
//   - contracts:getByCustomer       → عقود الزبون (النموذج الرسمي)
//   - contractItems:getByContract   → بنود العقد المختار
//   - print:getPrelevementData      → بيانات النموذج الكاملة
//   - payments:getCustomerContracts → مبالغ الاقتطاع الشهرية (رسالة التوقيف)
//   - settings:getAll               → بيانات المُرسِل (رسالة التوقيف)
//
// الصلاحية: print.view (رؤية الصفحة).
//
// الطباعة: بوابتان مُلحقتان بـ <body> — #pf-print-portal (النموذج الرسمي
// A4 landscape) و.sp-print-portal (رسالة التوقيف A4 portrait). قواعد
// @media print المنسّقة في PrelevementForm.css وStopPrelevementLetter.css
// تُخفي كل ما عدا البوابة النشطة (لا تداخل بين البوابتين)، و@page portrait
// تُحقن ديناميكيًا في StopPrelevementPrintPortal. يكفي window.print().

import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Ban,
  Check,
  CreditCard,
  FileText,
  Phone,
  Printer,
  Repeat,
} from "lucide-react";
import { cn } from "../lib/cn";

import { PageHeader } from "../components/layout/PageHeader";
import { Button, Card, CardContent, Tabs } from "../components/ui";
import { useCan } from "../hooks";
import type { Customer, Contract, ContractItem } from "../types";
import { CustomerPicker } from "../components/print/CustomerPicker";
import { ContractItemPicker } from "../components/print/ContractItemPicker";
import { StopPrelevementFlow } from "../components/print/StopPrelevementFlow";
import { useStopPrelevement } from "../components/print/useStopPrelevement";

// ============================================================
// الصفحة الرئيسية — تبويبا الوضعين
// ============================================================
export function PrintPage() {
  const { t } = useTranslation();

  // صلاحية الطباعة
  const canPrint = useCan("print.view");

  // التبويب النشط: النموذج الرسمي أو رسالة توقيف الاقتطاع
  const [mode, setMode] = useState<"form" | "stop">("form");

  // حالة النموذج الرسمي — الزبون ثم العقد ثم البند
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [selectedItem, setSelectedItem] = useState<ContractItem | null>(null);

  // حالة رسالة توقيف الاقتطاع (الزبائن + المبالغ + المرحلة)
  const stop = useStopPrelevement();

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("print.title")}
        description={
          mode === "stop"
            ? stop.phase === "pick"
              ? t("print.stopPageHint")
              : t("print.stopComposeHint")
            : selectedCustomer
              ? t("print.stepTwoHint")
              : t("print.pageHint")
        }
        icon={<Printer className="h-5 w-5" />}
        actions={
          mode === "form" && selectedCustomer ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Repeat className="h-4 w-4" />}
              onClick={() => {
                setSelectedCustomer(null);
                setSelectedContract(null);
                setSelectedItem(null);
              }}
            >
              {t("print.changeCustomer")}
            </Button>
          ) : undefined
        }
      />

      {/* تبويبا الوضعين */}
      <Tabs
        value={mode}
        onChange={(id) => setMode(id === "stop" ? "stop" : "form")}
        items={[
          {
            id: "form",
            label: t("print.modeForm"),
            icon: <FileText className="h-4 w-4" />,
          },
          {
            id: "stop",
            label: t("print.modeStop"),
            icon: <Ban className="h-4 w-4" />,
          },
        ]}
      />

      {/* ===== الوضع 1: النموذج الرسمي — الخطوة 1 ===== */}
      {mode === "form" && !selectedCustomer && (
        <>
          <PrintSteps step={1} />
          <CustomerPicker
            canPrint={canPrint}
            onSelect={(c) => {
              setSelectedCustomer(c);
              setSelectedContract(null);
              setSelectedItem(null);
            }}
          />
        </>
      )}

      {/* ===== الوضع 1: النموذج الرسمي — الخطوتان 2 و 3 ===== */}
      {mode === "form" && selectedCustomer && (
        <>
          <PrintSteps step={selectedItem ? 3 : 2} />
          <CustomerBanner customer={selectedCustomer} />
          <ContractItemPicker
            customer={selectedCustomer}
            selectedContract={selectedContract}
            onSelectContract={(c) => {
              setSelectedContract(c);
              setSelectedItem(null); // يُختار أول بند تلقائيًا عند جلب البنود
            }}
            selectedItem={selectedItem}
            onSelectItem={setSelectedItem}
          />
        </>
      )}

      {/* ===== الوضع 2: رسالة توقيف الاقتطاع ===== */}
      {mode === "stop" && <StopPrelevementFlow ctrl={stop} canPrint={canPrint} />}
    </div>
  );
}

// ============================================================
// مؤشر الخطوات: الزبون ← العقد ← الطباعة (النموذج الرسمي)
// ============================================================
function PrintSteps({ step }: { step: 1 | 2 | 3 }) {
  const { t } = useTranslation();
  const steps = [
    { n: 1, label: t("print.stepCustomer") },
    { n: 2, label: t("print.stepContract") },
    { n: 3, label: t("print.stepPrint") },
  ] as const;

  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
      {steps.map((s, i) => {
        const done = s.n < step;
        const current = s.n === step;
        return (
          <li key={s.n} className="flex items-center gap-2">
            {i > 0 && (
              <span className="h-px w-6 bg-[var(--border)]" aria-hidden="true" />
            )}
            <span
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                done && "bg-[var(--color-primary-600)] text-white",
                current &&
                  "border-2 border-[var(--color-primary-600)] bg-[var(--color-primary-50)] text-[var(--color-primary-700)]",
                !done &&
                  !current &&
                  "border border-[var(--border)] text-[var(--text-muted)]"
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : s.n}
            </span>
            <span
              className={cn(
                "text-xs font-medium",
                current
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              )}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// ============================================================
// بطاقة معلومات الزبون المختار (الخطوة 2/3 من النموذج الرسمي)
// ============================================================
function CustomerBanner({ customer }: { customer: Customer }) {
  const { t } = useTranslation();
  const initials =
    `${customer.firstName?.[0] ?? ""}${customer.lastName?.[0] ?? ""}`.trim() ||
    "?";

  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-lg font-bold text-[var(--color-primary-700)]">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-[var(--text-primary)]">
              {customer.firstName} {customer.lastName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <CreditCard className="h-4 w-4" />
                {t("customers.ccp")}: {customer.ccp} / {customer.ccpKey}
              </span>
              {customer.phone && (
                <span className="inline-flex items-center gap-1.5" dir="ltr">
                  <Phone className="h-4 w-4" />
                  {customer.phone}
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default PrintPage;
