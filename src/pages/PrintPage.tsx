// frontend/src/pages/PrintPage.tsx
// YasFacilite — صفحة طباعة نموذج DEMANDE DE PRELEVEMENT SUR COMPTE CCP (P0 #5).
//
// هيكل جديد مقسّم إلى مكوّنات مستقلة (تجربة مستخدم أفضل):
//   1. CustomerPicker      — الخطوة 1: بحث الزبائن + فلترة بالفئات المحفوظة
//                            في قاعدة البيانات (categories:list) + بطاقات زبائن.
//   2. ContractItemPicker  — الخطوة 2: شريط عقود الزبون + بطاقات البنود
//                            مع فئة كل بند (يُختار أول عقد وأول بند تلقائيًا).
//   3. PrelevementPreview  — الخطوة 3: معاينة النموذج + شريط الطباعة.
//
// التدفّق: اختر زبونًا → اختر عقدًا (أول بند يُختار تلقائيًا فتظهر المعاينة
// فورًا) → اطبع. النموذج مُعاد بناؤه بـ HTML/CSS مطابق للنموذج الرسمي
// (EtatDemandePrelev1.rtf) — انظر components/print/PrelevementForm.tsx.
//
// قنوات IPC:
//   - categories:list             → شارات الفلترة + أسماء فئات البنود
//   - customers:search            → اختيار الزبون (يدعم فلتر categoryId)
//   - contracts:getByCustomer     → عقود الزبون
//   - contractItems:getByContract → بنود العقد المختار
//   - print:getPrelevementData    → بيانات النموذج الكاملة
//
// الصلاحية: print.view (رؤية الصفحة). الطباعة نفسها لا تتطلب صلاحية إضافية
// لأن النموذج جزء من دورة العمل الأساسية.
//
// الطباعة: <PrelevementPrintPortal> يُلحق نسخة الطباعة بـ <body> داخل
// #pf-print-portal، وقواعد @media print في PrelevementForm.css تُخفي كل ما
// عداها وتضبط @page A4 landscape. لذلك يكفي استدعاء window.print() مباشرة
// (لا حاجة لـ class "print-mode" ولا لقواعد globals.css).

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, CreditCard, Phone, Printer, Repeat } from "lucide-react";
import { cn } from "../lib/cn";

import { PageHeader } from "../components/layout/PageHeader";
import { Button, Card, CardContent } from "../components/ui";
import { useCan } from "../hooks";
import type { Customer, Contract, ContractItem } from "../types";
import { CustomerPicker } from "../components/print/CustomerPicker";
import { ContractItemPicker } from "../components/print/ContractItemPicker";
import { PrelevementPreview } from "../components/print/PrelevementPreview";

// ============================================================
// الصفحة الرئيسية — منسّق الخطوات الثلاث
// ============================================================
export function PrintPage() {
  const { t } = useTranslation();

  // صلاحية الطباعة
  const canPrint = useCan("print.view");

  // الحالة المحلية — الزبون ثم العقد ثم البند
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [selectedItem, setSelectedItem] = useState<ContractItem | null>(null);

  // ============================================================
  // الخطوة 1: بحث الزبائن واختيار أحدهم (قبل اختيار زبون)
  // ============================================================
  if (!selectedCustomer) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("print.title")}
          description={t("print.pageHint")}
          icon={<Printer className="h-5 w-5" />}
        />
        <PrintSteps step={1} />
        <CustomerPicker
          canPrint={canPrint}
          onSelect={(c) => {
            setSelectedCustomer(c);
            setSelectedContract(null);
            setSelectedItem(null);
          }}
        />
      </div>
    );
  }

  // ============================================================
  // الخطوة 2 + 3: عقود الزبون + البنود + معاينة النموذج
  // ============================================================
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("print.title")}
        description={t("print.stepTwoHint")}
        icon={<Printer className="h-5 w-5" />}
        actions={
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
        }
      />

      <PrintSteps step={selectedItem ? 3 : 2} />

      {/* بطاقة معلومات الزبون */}
      <CustomerBanner customer={selectedCustomer} />

      {/* شريط العقود + بطاقات البنود + المعاينة */}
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
    </div>
  );
}

// ============================================================
// مؤشر الخطوات: الزبون ← العقد ← الطباعة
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
// بطاقة معلومات الزبون المختار (الخطوة 2/3)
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
