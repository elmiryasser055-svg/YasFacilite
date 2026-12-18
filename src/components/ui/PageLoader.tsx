// frontend/src/components/ui/PageLoader.tsx
// YasFacilite — شاشة تحميل عصرية عند التنقل بين الصفحات (نمط loading.tsx).
//
// تُعرض كـ fallback لـ Suspense في AppLayout أثناء تحميل chunk الصفحة
// الجديدة، بحيث تبقى القائمة الجانبية والرأس ظاهرين ويتغيّر محتوى
// الصفحة فقط — تمامًا مثل loading.tsx في Next.js.
//
// التصميم:
//   - شعار التطبيق يتنفس (نبض scale خفيف)
//   - حلقة تحميل متدرجة (conic-gradient) تدور حول الشعار
//   - نص «جارٍ التحميل...» بلون خافت
//   - احترام prefers-reduced-motion (بلا حركة)
//   - RTL/LTR: المحتوى متمركز فلا يتأثر بالاتجاه

import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../lib/animations";
import { AppLogo } from "./AppLogo";

export function PageLoader({ label }: { label?: string }) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();

  return (
    <div
      className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4 py-10"
      role="status"
      aria-live="polite"
      aria-label={label ?? t("common.loading")}
    >
      {/* الشعار + الحلقة الدوارة */}
      <div className="relative flex h-20 w-20 items-center justify-center">
        {reduced ? (
          // بلا حركة: حلقة ساكنة بلون الحدود
          <span className="absolute inset-0 rounded-full border-2 border-[var(--border-light)]" />
        ) : (
          <motion.span
            className="absolute inset-0 rounded-full"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, transparent 240deg, var(--color-primary-500) 320deg, var(--color-primary-300) 360deg)",
              // حلقة مجوّفة: نُخفي المركز ليبقى الشعار مرئيًا
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
            }}
            animate={{ rotate: 360 }}
            transition={{ duration: 1.1, ease: "linear", repeat: Infinity }}
          />
        )}
        <motion.div
          className="flex h-12 w-12 items-center justify-center"
          animate={reduced ? undefined : { scale: [1, 1.06, 1] }}
          transition={{
            duration: 1.6,
            ease: "easeInOut",
            repeat: Infinity,
          }}
        >
          {/* AppLogo يتتبع الثيم (فاتح/مظلم) — نفس مكوّن الشعار الموحّد */}
          <AppLogo variant="col" className="h-12 w-12 rounded-xl object-contain" />
        </motion.div>
      </div>

      {/* نص التحميل */}
      <motion.p
        className="text-sm font-medium text-[var(--text-muted)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
      >
        {label ?? t("common.loading")}
      </motion.p>
    </div>
  );
}
