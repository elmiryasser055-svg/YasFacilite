// frontend/src/components/print/StopPrelevementCompose.tsx
// YasFacilite — توقيف الاقتطاع / الخطوة 2: اختيار العقود + الرسالة + الطباعة.
//
// مكوّن مستقل (تقسيم مكوّنات صفحة الطباعة):
//   • بيانات المُرسِل تُعبّأ تلقائيًا من إعدادات المتجر (settings:getAll:
//     store.name / store.ccp / store.ccpKey / store.phone / store.address)
//     وتُحفظ محليًا (localStorage) حتى لا يعيد صاحب المحل كتابتها كل مرة.
//   • لكل زبون مختار: قائمة عقوده كمربعات اختيار حقيقية (input
//     type="checkbox" وليس radio) — يمكن توقيف عدة عقود لنفس الزبون
//     معًا؛ كل عقد مختار يصبح صفًا مستقلًا في جدول الرسالة برقم العقد
//     (ref) ودفعه المتبقي كـ Montant mensuel (قابل للتعديل اليدوي قبل
//     الطباعة)، وزر «تحديد كل العقود» يفعّل/يعطّل مربعات الزبون كاملة.
//     الزبون بلا عقود مختارة يظهر صفًا يدويًا بمبلغ مُدخل يدويًا.
//   • التعليم التلقائي: عند الطباعة تُستدعى contracts:stopDeduction لكل
//     عقد مختار — تُعلَّم كل أقساطه المعلّقة (pending) كـ «متوقفة» فتختفي
//     من دورة الاقتطاع الشهرية ومن تصدير ETAT BALAYAGE، ويصبح العقد
//     وبنوده النشطة «الاقتطاع متوقف» بدل «نشط» في صفحة العقود، مع إبطال
//     الكاش لتتحدث شاشات الاقتطاعات والعقود والتقارير فورًا.
//   • المعاينة المصغّرة على الشاشة + نسخة الطباعة داخل .sp-print-portal
//     (StopPrelevementPrintPortal) — الطباعة عبر window.print() مباشرة؛
//     قواعد @media print المنسّقة مع PrelevementForm.css تُخفي كل ما
//     عدا البوابة النشطة، و@page portrait تُحقن ديناميكيًا في البوابة.
//
// إعادة الهيكلة (تجربة المستخدم + style + animation):
//   • شريط الأوامر العلوي أصبح ثابتًا عند التمرير (sticky + زجاج معزز)
//     — زر الطباعة والإجمالي ظاهران دائمًا مهما طالت قائمة الزبائن،
//     مع شرائح إحصاء أيقونية (العقود الموقوفة + إجمالي المتبقي).
//   • تنبيه المبالغ الصفرية أصبح بلون التحذير الرسمي مع دخول متحرك.
//   • بطاقات الزبائن تدخل بحركة stagger متدرجة داخل بطاقة الصفوف.
//   • محرّر المبلغ (Montant mensuel) يظهر/يختفي بحركة توسيع height
//     ناعمة عند اختيار/إزالة العقد بدل القفز المفاجئ، وكذلك الصف
//     اليدوي للزبون بلا عقود مختارة.
//   • المعاينة تدخل بحركة fade + slide صغيرة عند فتح الشاشة.
//   • كل الحركات تحترم prefers-reduced-motion عبر motionOrStatic.

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "framer-motion";
import type { Variants } from "framer-motion";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ClipboardList,
  Coins,
  FileText,
  Printer,
  Undo2,
  User,
  X,
} from "lucide-react";
import { cn } from "../../lib/cn";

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
import {
  motionOrStatic,
  staggerContainer,
  staggerItem,
  usePrefersReducedMotion,
} from "../../lib/animations";
import { formatDzdInt } from "../../lib/format";
import type {
  Customer,
  ContractOverview,
  IpcResult,
  StopContractDeductionResult,
} from "../../types";
import {
  StopPrelevementLetter,
  StopPrelevementPrintPortal,
} from "./StopPrelevementLetter";
import type { StopPrelevementData } from "./StopPrelevementLetter";
import { ctMontantKey, cuMontantKey } from "./useStopPrelevement";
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
// صف في جدول الرسالة — صف لكل عقد مختار (برقم العقد) + صف يدوي
// للزبون بلا عقود مختارة
// ============================================================
interface StopComposeRow {
  customer: Customer;
  contract: ContractOverview | null;
  key: string;    // ct:<contractId> أو cu:<customerId>
  montant: number;
}

// ============================================================
// رقم متحرك (count-up) — قيمة الإجمالي تتبدّل بنعومة بدل القفزة،
// عبر motion value + animate من framer-motion. مع تقليل الحركة:
// القيمة تُعرض ثابتة فورًا.
// ============================================================
function AnimatedNumber({
  value,
  format,
  reduced,
}: {
  value: number;
  format: (n: number) => string;
  reduced: boolean;
}) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(Math.round(v)));

  useEffect(() => {
    if (reduced) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.45, ease: "easeOut" });
    return () => controls.stop();
  }, [value, reduced, mv]);

  return <motion.span className="tabular-nums">{text}</motion.span>;
}

// ============================================================
// شريحة إحصاء في شريط الأوامر — أيقونة + تسمية + قيمة (نص أو رقم متحرك)
// ============================================================
function CommandChip({
  icon,
  label,
  value,
  emphasize,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  emphasize?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-hover)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
      <span className="text-[var(--color-primary-500)]">{icon}</span>
      {label}:{" "}
      <strong
        className={cn(
          "tabular-nums",
          emphasize
            ? "text-[var(--color-primary-700)]"
            : "text-[var(--text-primary)]"
        )}
      >
        {value}
      </strong>
    </span>
  );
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
  const reduced = usePrefersReducedMotion();
  const rowsV = motionOrStatic(staggerContainer, reduced);
  const rowV = motionOrStatic(staggerItem, reduced);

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

  // صفوف جدول الرسالة — صف لكل عقد مختار لكل زبون (عدة عقود لنفس
  // الزبون = عدة صفوف برقم العقد نفسه للزبون تتمايز بها)، بترتيب عقود
  // الزبون في قاعدة البيانات ثم ترتيب اختيار الزبائن. الزبون بلا عقود
  // مختارة يظهر صفًا يدويًا بمفتاح cu:.
  const rows = useMemo(() => {
    const out: StopComposeRow[] = [];

    for (const c of ctrl.customers) {
      const contracts = ctrl.overviews[c.id]?.contracts ?? [];
      const selected = ctrl.selectedContracts[c.id] ?? [];

      for (const ct of contracts) {
        if (!selected.includes(ct.id)) continue;
        out.push({
          customer: c,
          contract: ct,
          key: ctMontantKey(ct.id),
          montant:
            ctrl.montants[ctMontantKey(ct.id)] ??
            Math.max(0, Math.round(ct.totals.remainingAmount)),
        });
      }

      // بلا عقود مختارة (لا عقود أصلًا أو لم يُختر شيء) — صف يدوي
      if (selected.length === 0) {
        out.push({
          customer: c,
          contract: null,
          key: cuMontantKey(c.id),
          montant: ctrl.montants[cuMontantKey(c.id)] ?? 0,
        });
      }
    }

    return out;
  }, [ctrl.customers, ctrl.overviews, ctrl.selectedContracts, ctrl.montants]);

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
        // رقم العقد (FP + YY + NNNN) — يميّز صفوف عدة عقود لنفس الزبون؛
        // الصف اليدوي بلا عقد يعرض «—» في الجدول
        contrat: r.contract?.ref,
        montant: r.montant,
      })),
      showSignature: true,
    }),
    [header, rows]
  );

  // ===== التعليم التلقائي للأقساط كـ «متوقفة» عند الطباعة =====
  // تأكيد قبل التنفيذ (عملية تعدّل قاعدة البيانات) ثم توقيف كل العقود
  // المختارة لكل زبون (قناة ذرّية لكل عقد) ثم الطباعة. التوقيف قابل
  // لإعادة المحاولة بأمان: القسط المعلَّم مسبقًا لم يعد pending فلن
  // يُلمس مرتين.
  const [markConfirmOpen, setMarkConfirmOpen] = useState(false);
  const [marking, setMarking] = useState(false);

  async function markStoppedAndPrint() {
    setMarkConfirmOpen(false);
    setMarking(true);
    try {
      let totalMarked = 0;

      for (const c of ctrl.customers) {
        // كل العقود المختارة لهذا الزبون — عدة عقود تُوقَف معًا
        const contractIds = ctrl.selectedContracts[c.id] ?? [];
        let customerMarked = 0;

        for (const contractId of contractIds) {
          // توقيف ذرّي لعقد واحد في الـ backend (contracts:stopDeduction):
          // كل أقساطه المعلّقة (pending) تصبح «متوقفة»، والعقد وبنوده
          // النشطة تصبح «الاقتطاع متوقف» — كي لا يواصل العقد الظهور
          // «نشطًا» في صفحة العقود بعد توقيف اقتطاعه. القناة آمنة لإعادة
          // المحاولة: القسط المعلَّم مسبقًا لم يعد pending فلن يُلمس مرتين.
          const res = (await invoke("contracts:stopDeduction", {
            id: contractId,
          })) as IpcResult<StopContractDeductionResult>;
          const out = unwrap(res, "contracts:stopDeduction");
          customerMarked += out.installmentsStopped;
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
      {/* شريط الأوامر الثابت — عودة + عدّادات + الطباعة ظاهرة دائمًا */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="sticky top-4 z-20"
      >
        <Card className="yc-glass-strong">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Undo2 className="h-4 w-4" />}
                onClick={ctrl.gotoPick}
              >
                {t("print.stopBack")}
              </Button>
              <Badge color="blue">
                {t("print.stopSelectedCount", { count: ctrl.customers.length })}
              </Badge>
              <CommandChip
                icon={<FileText className="h-3.5 w-3.5" />}
                label={t("print.stopContractsCount")}
                value={String(rows.filter((r) => r.contract !== null).length)}
              />
              <CommandChip
                icon={<Coins className="h-3.5 w-3.5" />}
                label={t("print.stopTotal")}
                // الإجمالي يتبدّل بعدّ متصاعد ناعم (count-up) بدل القفزة
                value={
                  <AnimatedNumber
                    value={total}
                    format={formatDzdInt}
                    reduced={reduced}
                  />
                }
                emphasize
              />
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
      </motion.div>

      {/* تنبيه مبالغ صفرية — لا يمنع الطباعة (المستخدم قد يريد التعديل
          ثم الطباعة) — بلون التحذير الرسمي ودخول متحرك */}
      {zeroRows > 0 && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-warning-500)] bg-[var(--color-warning-50)] px-4 py-3 text-sm text-[var(--color-warning-600)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t("print.stopZeroMontant")}</span>
        </motion.div>
      )}

      {/* بيانات المُرسِل */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <User className="h-4 w-4 text-[var(--color-primary-500)]" />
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

      {/* الزبائن وعقودهم — لكل زبون: اختيار متعدد للعقود المراد إيقافها
          مع مبلغ مستقل لكل عقد (Montant mensuel في جدول الرسالة) —
          البطاقات تدخل بحركة stagger متدرجة */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <ClipboardList className="h-4 w-4 text-[var(--color-primary-500)]" />
              {t("print.stopRowsTitle")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("print.stopMontantHint")}
            </p>
          </div>

          <motion.div
            variants={rowsV}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {ctrl.customers.map((customer) => (
              <StopCustomerRow
                key={customer.id}
                ctrl={ctrl}
                customer={customer}
                itemVariants={rowV}
              />
            ))}
          </motion.div>
        </CardContent>
      </Card>

      {/* المعاينة على الشاشة (مصغّرة) — الطباعة تتم من النسخة داخل البوابة */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="sp-screen-preview rounded-xl border border-[var(--border)] bg-white p-4"
      >
        <StopPrelevementLetter data={letterData} />
      </motion.div>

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
// بطاقة زبون: اسمه + عقوده كمربعات اختيار حقيقية (عدة عقود لنفس
// الزبون تُوقَف معًا) + مبلغ مستقل لكل عقد مختار / مبلغ يدوي بلا عقود
// مختارة — تدخل بحركة stagger، ومحرّر المبلغ يوسّع/ينكمش بنعومة
// ============================================================
function StopCustomerRow({
  ctrl,
  customer,
  itemVariants,
}: {
  ctrl: StopPrelevementController;
  customer: StopPrelevementController["customers"][number];
  itemVariants: Variants;
}) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const overview = ctrl.overviews[customer.id];
  const contracts = overview?.contracts ?? [];
  const selectedIds = ctrl.selectedContracts[customer.id] ?? [];
  const isLoading = ctrl.loadingIds.includes(customer.id);
  const marked = ctrl.markedCounts[customer.id] ?? 0;
  const manualMontant = ctrl.montants[cuMontantKey(customer.id)] ?? 0;
  // هل كل عقود الزبون مختارة؟ (لتبديل زر «تحديد كل العقود» ↔ «إلغاء تحديد الكل»)
  const allSelected =
    contracts.length > 0 &&
    contracts.every((ct) => selectedIds.includes(ct.id));

  // حركة توسيع/انكماش مشتركة لمحرّرات المبالغ
  const expandTransition = reduced
    ? { duration: 0.01 }
    : { duration: 0.25, ease: "easeOut" as const };

  return (
    <motion.div
      variants={itemVariants}
      className="rounded-xl border border-[var(--border)] p-3"
    >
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

      {/* العقود — مربعات اختيار حقيقية (checkbox): عدة عقود لنفس الزبون
          تُوقَف معًا، وكل عقد مختار يصبح صفًا مستقلًا في جدول الرسالة
          برقم العقد + زر تحديد/إلغاء كل العقود دفعة واحدة */}
      <div className="mt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {t("print.stopChooseContract")}
          </p>
          {!isLoading && contracts.length > 0 && (
            <button
              type="button"
              onClick={() =>
                allSelected
                  ? ctrl.setCustomerContracts(customer.id, [])
                  : ctrl.setCustomerContracts(
                      customer.id,
                      contracts.map((ct) => ct.id)
                    )
              }
              className="text-xs font-semibold text-[var(--color-primary-700)] hover:underline"
            >
              {allSelected
                ? t("print.stopClearSelection")
                : t("print.stopSelectAll")}
            </button>
          )}
        </div>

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
            role="group"
            aria-label={t("print.stopChooseContract")}
            className="space-y-2"
          >
            {contracts.map((ct) => {
              const selected = selectedIds.includes(ct.id);
              const monthly = ct.items
                .filter((it) => it.status === "active")
                .reduce((sum, it) => sum + (it.amount ?? 0), 0);
              const rowMontant =
                ctrl.montants[ctMontantKey(ct.id)] ??
                Math.max(0, Math.round(ct.totals.remainingAmount));
              return (
                <div
                  key={ct.id}
                  className={
                    "rounded-lg border p-3 transition-[border-color,box-shadow,background-color] duration-200 " +
                    (selected
                      ? "border-[var(--color-primary-600)] bg-[var(--color-primary-50)] shadow-[var(--shadow-sm)]"
                      : "border-[var(--border)] hover:border-[var(--color-primary-500)] hover:bg-[var(--bg-hover)]")
                  }
                >
                  {/* سطر العقد — مربع اختيار حقيقي (input type="checkbox"
                      وليس radio): عدة مربعات تُفعَّل معًا لنفس الزبون،
                      والضغط في أي مكان السطر يبدّل المربع */}
                  <label className="flex w-full cursor-pointer items-center gap-3 text-start">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => ctrl.toggleContract(customer.id, ct.id)}
                      aria-label={`${t("print.stopContractId")}: ${ct.ref}`}
                      className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--color-primary-600)]"
                    />

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {t("print.stopContractId")}:
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]" dir="ltr">
                          {ct.ref}
                        </span>
                        {ct.status !== "active" && (
                          <Badge
                            color={
                              ct.status === "stopped"
                                ? "amber"
                                : ct.status === "completed"
                                  ? "blue"
                                  : "red"
                            }
                          >
                            {ct.status === "stopped"
                              ? t("contracts.statusStopped")
                              : ct.status === "completed"
                                ? t("contracts.statusCompleted")
                                : t("contracts.statusCancelled")}
                          </Badge>
                        )}
                        {/* شارة «سيُوقَف» — علامة صح تدخل بحركة spring عند
                            اختيار العقد (نفس لغة بطاقات بنود النموذج) */}
                        {selected && (
                          <motion.span
                            className="flex shrink-0"
                            initial={reduced ? false : { scale: 0, rotate: -90 }}
                            animate={{ scale: 1, rotate: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 22,
                            }}
                            aria-hidden="true"
                          >
                            <CheckCircle2 className="h-4 w-4 text-[var(--color-primary-600)]" />
                          </motion.span>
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
                  </label>

                  {/* الدفع المتبقي على العقد — Montant mensuel في جدول
                      الرسالة، مستقل لكل عقد مختار وقابل للتعديل — يوسّع
                      ويَنكمش بحركة height ناعمة عند اختيار/إزالة العقد */}
                  <AnimatePresence initial={false}>
                    {selected && (
                      <motion.div
                        initial={reduced ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={
                          reduced ? { opacity: 0 } : { height: 0, opacity: 0 }
                        }
                        transition={expandTransition}
                        className="overflow-hidden"
                      >
                        <div className="mt-2 flex items-center justify-end gap-2 border-t border-dashed border-[var(--border)] pt-2">
                          <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
                            {t("print.stopMontant")}
                          </span>
                          <Input
                            type="number"
                            min={0}
                            step={100}
                            value={rowMontant}
                            onChange={(e) =>
                              ctrl.setMontant(
                                ctMontantKey(ct.id),
                                Math.max(
                                  0,
                                  Math.round(Number(e.target.value) || 0)
                                )
                              )
                            }
                            dir="ltr"
                            className="w-32 text-start tabular-nums"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* تلميح عند وجود عقود دون اختيار أيٍّ منها */}
        {!isLoading && contracts.length > 0 && selectedIds.length === 0 && (
          <p className="mt-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-xs text-[var(--text-muted)]">
            {t("print.stopNoContractSelected")}
          </p>
        )}
      </div>

      {/* صف يدوي — للزبون بلا عقود أو بلا عقود مختارة — يوسّع/ينكمش
          بنفس حركة محرّر مبلغ العقد */}
      <AnimatePresence initial={false}>
        {!isLoading && selectedIds.length === 0 && (
          <motion.div
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={expandTransition}
            className="overflow-hidden"
          >
            <div className="mt-3 flex items-center justify-end gap-2 border-t border-dashed border-[var(--border)] pt-3">
              <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
                {t("print.stopMontant")}
              </span>
              <Input
                type="number"
                min={0}
                step={100}
                value={manualMontant}
                onChange={(e) =>
                  ctrl.setMontant(
                    cuMontantKey(customer.id),
                    Math.max(0, Math.round(Number(e.target.value) || 0))
                  )
                }
                dir="ltr"
                className="w-36 text-start tabular-nums"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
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
