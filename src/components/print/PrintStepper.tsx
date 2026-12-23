// frontend/src/components/print/PrintStepper.tsx
// YasFacilite — شريط الخطوات الموحّد لصفحة الطباعة (كلا الوضعين).
//
//   • نموذج الاقتطاع:  الزبون ← العقد ← الطباعة (3 خطوات)
//   • توقيف الاقتطاع:  اختيار الزبائن ← الرسالة والطباعة (خطوتان)
//
// الحركة (تحسين تجربة المستخدم):
//   • الخطوة المنجَزة: دائرة Navy ممتلئة وعلامة صح تدخل بحركة spring.
//   • الخطوة الحالية: تدرّج Navy + هالة نابضة خفيفة (animate-pulse-soft).
//   • وصلات التقدّم: خط يمتلئ من جهة البداية (RTL-aware) بحركة ناعمة.
//   • الخطوات المنجَزة قابلة للنقر للعودة (onStepClick): hover يرفع
//     الدائرة قليلًا ويُظهر حلقة هالة، والتسمية تسطَّر بنعومة — مع
//     focus-visible للوحة المفاتيح وtooltip «العودة إلى …».
//   • احترام prefers-reduced-motion: الحركات تُبسَّط أو تُعطَّل.
//
// يُعرض في بطاقة التحكم فوق محتوى الخطوة — يتحدّث فورًا عند تغيّر
// الخطوة بينما المحتوى نفسه يتبدّل بحركة انزلاق متّجهية (AnimatePresence
// في PrintPage) فيظل المستخدم مؤرّخًا بمكانه في التدفق.

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../lib/animations";

export interface PrintStepDef {
  key: string;
  label: string;
}

export function PrintStepper({
  steps,
  current,
  onStepClick,
}: {
  steps: PrintStepDef[];
  /** الخطوة الحالية — ترقيم يبدأ من 1 */
  current: number;
  /** اختياري: النقر على خطوة منجَزة يعيد المستخدم إليها (عودة فقط —
      لا قفز للأمام لأن بيانات الخطوات التالية تعتمد على ما قبلها) */
  onStepClick?: (stepIndex: number) => void;
}) {
  const reduced = usePrefersReducedMotion();
  const { t } = useTranslation();
  return (
    <ol
      className="flex flex-wrap items-center gap-x-2 gap-y-2"
      aria-label="steps"
    >
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        const isLast = i === steps.length - 1;
        // الخطوات المنجَزة فقط قابلة للنقر — والنقر متاح فقط عند تمرير
        // معالج العودة (كل وضع يقرر بنفسه ماذا يعني «العودة»).
        const clickable = done && !!onStepClick;

        const stepCircle = (
          <motion.span
            className={cn(
              "relative flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold",
              done &&
                "bg-[var(--color-primary-600)] text-white shadow-[var(--shadow-sm)]",
              active &&
                "bg-gradient-to-br from-[var(--color-primary-500)] to-[var(--color-primary-700)] text-white shadow-[0_0_0_4px_var(--color-primary-100)]",
              !done &&
                !active &&
                "border border-[var(--border)] bg-[var(--glass-bg)] text-[var(--text-muted)]"
            )}
          >
            {/* هالة نابضة للخطوة الحالية */}
            {active && !reduced && (
              <span
                className="absolute inset-0 rounded-full ring-2 ring-[var(--color-primary-300)] animate-pulse-soft"
                aria-hidden="true"
              />
            )}
            {done ? (
              <motion.span
                initial={reduced ? false : { scale: 0, rotate: -60 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="flex"
              >
                <Check className="h-3.5 w-3.5" />
              </motion.span>
            ) : (
              n
            )}
          </motion.span>
        );

        return (
          <li
            key={s.key}
            className={cn("flex items-center gap-2", !isLast && "min-w-0 flex-1")}
            aria-current={active ? "step" : undefined}
          >
            {/* دائرة الخطوة + تسميتها — المنجَزة زر عودة فعلي */}
            <span className="flex shrink-0 items-center gap-2">
              {clickable ? (
                <motion.button
                  type="button"
                  onClick={() => onStepClick?.(i)}
                  title={t("print.stepBackTo", { step: s.label })}
                  whileHover={reduced ? undefined : { y: -2, scale: 1.06 }}
                  whileTap={reduced ? undefined : { scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
                  aria-label={t("print.stepBackTo", { step: s.label })}
                >
                  {stepCircle}
                </motion.button>
              ) : (
                stepCircle
              )}
              {/* التسمية — على الشاشات الصغيرة تظهر للخطوة الحالية فقط،
                  وللخطوة المنجَزة القابلة للنقر تسطَّر عند التحويم */}
              <span
                className={cn(
                  "whitespace-nowrap text-xs",
                  active
                    ? "font-bold text-[var(--text-primary)]"
                    : done
                      ? "font-medium text-[var(--text-secondary)]"
                      : "font-medium text-[var(--text-muted)]",
                  !active && "hidden sm:inline",
                  clickable &&
                    "cursor-pointer underline-offset-4 hover:underline"
                )}
                onClick={clickable ? () => onStepClick?.(i) : undefined}
              >
                {s.label}
              </span>
            </span>

            {/* وصلة التقدّم نحو الخطوة التالية — تمتلئ عند تجاوز الخطوة */}
            {!isLast && (
              <span
                className="relative h-1 min-w-6 flex-1 overflow-hidden rounded-full bg-[var(--bg-hover)]"
                aria-hidden="true"
              >
                <motion.span
                  className="absolute inset-y-0 start-0 rounded-full bg-[var(--color-primary-500)]"
                  initial={false}
                  animate={{ width: done ? "100%" : "0%" }}
                  transition={
                    reduced
                      ? { duration: 0.01 }
                      : { duration: 0.45, ease: "easeOut" }
                  }
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default PrintStepper;
