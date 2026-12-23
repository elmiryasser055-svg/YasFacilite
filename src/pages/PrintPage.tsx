// frontend/src/pages/PrintPage.tsx
// YasFacilite — صفحة الطباعة بوضعين (تبويبان) — بعد إعادة الهيكلة:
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
// إعادة الهيكلة (تجربة المستخدم + style + animation):
//   • بطاقة تحكم موحّدة: تبويبا الوضعين + شريط خطوات واحد PrintStepper
//     يعمل للوضعين معًا (3 خطوات للنموذج، خطوتان للتوقيف) — كان شريط
//     الخطوات يظهر في وضع النموذج فقط ويغيب كليًا في وضع التوقيف.
//   • شارة عدّاد على تبويب «توقيف الاقتطاع» عند وجود زبائن مختارين —
//     عددهم ظاهر حتى قبل الانتقال إلى التبويب، وتنضغط بحركة spring
//     عند كل تغيّر في العدد (مفتاح على العدد نفسه).
//   • انتقالات RTL-aware متّجهية بين الخطوات والوضعين (AnimatePresence
//     mode=wait + slideInFromEdgeDir): التقدّم في التدفق ينزلق من جهة
//     بداية القراءة، والعودة تنزلق من الجهة المعاكسة فالإحساس «رجعنا
//     خطوة» لا «ظهرت شاشة جديدة» — مع احترام prefers-reduced-motion.
//   • شريط الخطوات يعمل كخريطة تنقل: الخطوات المنجَزة قابلة للنقر
//     للعودة (الزبون في النموذج، اختيار الزبائن في التوقيف).
//   • تمرير لأعلى عند كل انتقال كبير بين الخطوات — رأس الصفحة وشريط
//     الخطوات يظلان مرئيين بدل ترك المستخدم في منتصف القائمة السابقة.
//   • زر «تغيير الزبون» انتقل من رأس الصفحة البعيد إلى بطاقة الزبون
//     نفسها (CustomerBanner) — إجراء سياقي قرب السياق، مع avatar بحركة
//     spring عند ظهوره.
//
// مفتاح انتقال الخطوة (stepKey) مقصود مختلف عن رقم الخطوة: اختيار البند
// (2↔3 في النموذج) يحدّث شريط الخطوات فورًا بلا إعادة تركيب لمحتوى
// الخطوة — إعادة التركيب تجري فقط عند الانتقالات الكبيرة (اختيار زبون،
// تبديل وضع، تغيير مرحلة التوقيف).
//
// الاتجاه (dir): يُشتق من ترتيب تدفق موحّد للأوضاع والخطوات
//   0 اختيار الزبون ← 1 تفاصيل النموذج ← 2 اختيار زبائن التوقيف ← 3 الرسالة
// مقارنة الترتيب الحالي بالسابق في المرجع prevOrdinalRef تعطي +1 أماماً
// أو -1 خلفاً — والمرجع يُحدَّث في useEffect بعد الالتزام فيبقى الحساب
// صحيحًا حتى مع الرندر المزدوج في StrictMode.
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

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  CreditCard,
  FileText,
  Phone,
  Printer,
  Repeat,
} from "lucide-react";

import { PageHeader } from "../components/layout/PageHeader";
import { Button, Card, CardContent, Tabs } from "../components/ui";
import { useCan } from "../hooks";
import {
  motionOrStatic,
  slideInFromEdgeDir,
  useIsRTL,
  usePrefersReducedMotion,
} from "../lib/animations";
import type { Customer, Contract, ContractItem } from "../types";
import { CustomerPicker } from "../components/print/CustomerPicker";
import { ContractItemPicker } from "../components/print/ContractItemPicker";
import { StopPrelevementFlow } from "../components/print/StopPrelevementFlow";
import { PrintStepper } from "../components/print/PrintStepper";
import type { PrintStepDef } from "../components/print/PrintStepper";
import { useStopPrelevement } from "../components/print/useStopPrelevement";

// ============================================================
// الصفحة الرئيسية — تبويبا الوضعين + شريط الخطوات الموحد
// ============================================================
export function PrintPage() {
  const { t } = useTranslation();

  // صلاحية الطباعة
  const canPrint = useCan("print.view");

  // متغيرات الحركة — انتقال انزلاقي RTL-aware مع احترام تفضيل تقليل الحركة
  const rtl = useIsRTL();
  const reduced = usePrefersReducedMotion();

  // التبويب النشط: النموذج الرسمي أو رسالة توقيف الاقتطاع
  const [mode, setMode] = useState<"form" | "stop">("form");

  // حالة النموذج الرسمي — الزبون ثم العقد ثم البند
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [selectedItem, setSelectedItem] = useState<ContractItem | null>(null);

  // حالة رسالة توقيف الاقتطاع (الزبائن + المبالغ + المرحلة)
  const stop = useStopPrelevement();

  // رقم الخطوة الحالية في كل وضع — يغذي شريط الخطوات الموحد
  // (اختيار البند 2↔3 يحدّث المؤشر فورًا دون إعادة تركيب المحتوى)
  const formStep: 1 | 2 | 3 = !selectedCustomer ? 1 : selectedItem ? 3 : 2;
  const stopStep: 1 | 2 = stop.phase === "pick" ? 1 : 2;
  const currentStep = mode === "form" ? formStep : stopStep;

  // خطوات كل وضع — خطوات النموذج الرسمي وخطوتا رسالة التوقيف
  const steps: PrintStepDef[] =
    mode === "form"
      ? [
          { key: "customer", label: t("print.stepCustomer") },
          { key: "contract", label: t("print.stepContract") },
          { key: "print", label: t("print.stepPrint") },
        ]
      : [
          { key: "pick", label: t("print.stopStepPick") },
          { key: "letter", label: t("print.stopStepLetter") },
        ];

  // مفتاح الانتقال — يتغير فقط في الانتقالات الكبيرة (اختيار زبون،
  // تبديل وضع، تغيير مرحلة التوقيف) فيشغّل حركة الانزلاق بين الشاشات
  const stepKey =
    mode === "form"
      ? `form-${selectedCustomer ? "detail" : "pick"}`
      : `stop-${stop.phase}`;

  // الاتجاه: ترتيب تدفق موحّد — 0 اختيار الزبون، 1 تفاصيل النموذج،
  // 2 اختيار زبائن التوقيف، 3 رسالة التوقيف. المقارنة بالسابق تعطي
  // +1 (تقدّم) أو -1 (عودة) فتنزلق الشاشة من الجهة المناسبة للقراءة.
  const flowOrdinal =
    mode === "form"
      ? selectedCustomer
        ? 1
        : 0
      : stop.phase === "pick"
        ? 2
        : 3;
  const prevOrdinalRef = useRef(flowOrdinal);
  const dir: 1 | -1 | 0 =
    flowOrdinal > prevOrdinalRef.current
      ? 1
      : flowOrdinal < prevOrdinalRef.current
        ? -1
        : 0;
  useEffect(() => {
    prevOrdinalRef.current = flowOrdinal;
  }, [flowOrdinal]);
  const stepV = motionOrStatic(slideInFromEdgeDir(rtl, dir), reduced);

  // تمرير لأعلى عند كل انتقال كبير — رأس الصفحة وشريط الخطوات يظلان
  // مرئيين، والمحتوى الجديد يُقرأ من بدايته (سلس مع تقليل الحركة).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [stepKey, reduced]);

  const resetCustomer = () => {
    setSelectedCustomer(null);
    setSelectedContract(null);
    setSelectedItem(null);
  };

  // العودة عبر شريط الخطوات — الخطوات المنجَزة فقط قابلة للنقر:
  //   • النموذج: النقر على «الزبون» يعيد شاشة الاختيار.
  //   • التوقيف: النقر على «اختيار الزبائن» يعيد مرحلة الاختيار
  //     (الحالة تبقى محفوظة فيدخل المستخدم على اختياراته السابقة).
  const handleStepClick = (i: number) => {
    if (i !== 0) return;
    if (mode === "form") resetCustomer();
    else if (stop.phase === "compose") stop.gotoPick();
  };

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
      />

      {/* بطاقة التحكم — تبويبا الوضعين + شريط الخطوات الموحد */}
      <Card>
        <CardContent className="space-y-4">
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
                // شارة عدّاد الزبائن المختارين — ظاهرة حتى قبل فتح التبويب،
                // وتنضغط بحركة spring عند كل تغيّر في العدد (مفتاح على العدد)
                badge:
                  stop.customers.length > 0 ? (
                    <motion.span
                      key={stop.customers.length}
                      initial={reduced ? false : { scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={
                        reduced
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 500, damping: 20 }
                      }
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent-500)] px-1.5 text-[11px] font-bold text-white"
                    >
                      {stop.customers.length}
                    </motion.span>
                  ) : undefined,
              },
            ]}
          />
          <PrintStepper
            steps={steps}
            current={currentStep}
            onStepClick={handleStepClick}
          />
        </CardContent>
      </Card>

      {/* محتوى الخطوة — انتقال انزلاقي RTL-aware بين الخطوات والوضعين */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={stepKey}
          variants={stepV}
          initial="hidden"
          animate="show"
          exit="exit"
        >
          {/* ===== الوضع 1: النموذج الرسمي — الخطوة 1 ===== */}
          {mode === "form" && !selectedCustomer && (
            <CustomerPicker
              canPrint={canPrint}
              onSelect={(c) => {
                setSelectedCustomer(c);
                setSelectedContract(null);
                setSelectedItem(null); // يُختار أول بند تلقائيًا عند جلب البنود
              }}
            />
          )}

          {/* ===== الوضع 1: النموذج الرسمي — الخطوتان 2 و 3 ===== */}
          {mode === "form" && selectedCustomer && (
            <div className="space-y-4">
              <CustomerBanner customer={selectedCustomer} onReset={resetCustomer} />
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
          )}

          {/* ===== الوضع 2: رسالة توقيف الاقتطاع ===== */}
          {mode === "stop" && <StopPrelevementFlow ctrl={stop} canPrint={canPrint} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// بطاقة معلومات الزبون المختار (الخطوة 2/3 من النموذج الرسمي)
// — زر «تغيير الزبون» انتقل إلى هنا كإجراء سياقي بجانب بياناته
// ============================================================
function CustomerBanner({
  customer,
  onReset,
}: {
  customer: Customer;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const initials =
    `${customer.firstName?.[0] ?? ""}${customer.lastName?.[0] ?? ""}`.trim() ||
    "?";

  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4">
          {/* Avatar — يدخل بحركة spring (يُعطَّل مع تقليل الحركة) */}
          <motion.div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-primary-100)] to-[var(--color-primary-200)] text-lg font-bold text-[var(--color-primary-700)] ring-2 ring-[var(--glass-border)]"
            initial={reduced ? false : { scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={
              reduced
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 400, damping: 22 }
            }
          >
            {initials}
          </motion.div>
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
          {/* إجراء سياقي — تغيير الزبون من مكانه مباشرة */}
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Repeat className="h-4 w-4" />}
            onClick={onReset}
          >
            {t("print.changeCustomer")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default PrintPage;
