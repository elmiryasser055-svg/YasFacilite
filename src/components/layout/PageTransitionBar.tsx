// frontend/src/components/layout/PageTransitionBar.tsx
// YasFacilite — شريط تقدم علوي رفيع عند التنقل بين الصفحات (نمط NProgress).
//
// يظهر لحظة تغيّر المسار ويمتلئ بموازاة انتقال الصفحة ثم يتلاشى،
// فيعطي إحساسًا فوريًا بالاستجابة حتى إذا تأخر جلب بيانات الصفحة.
//   - يبدأ من جهة البداية: RTL من اليمين، LTR من اليسار (origin).
//   - يتوقف تمامًا عند تفضيل تقليل الحركة (prefers-reduced-motion).
//   - pointer-events-none: لا يعترض النقرات إطلاقًا.

import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../lib/animations";

const BAR_DURATION_MS = 600; // مدة امتلاء الشريط قبل تلاشيه

export function PageTransitionBar() {
  const location = useLocation();
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (reduced) return; // بلا حركة — لا شريط
    setActive(true);
    const timer = setTimeout(() => setActive(false), BAR_DURATION_MS);
    return () => clearTimeout(timer);
  }, [location.pathname, reduced]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 rtl:origin-right"
          style={{
            background:
              "linear-gradient(90deg, var(--color-primary-400), var(--color-primary-600))",
            boxShadow: "0 0 8px var(--color-primary-400)",
          }}
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      )}
    </AnimatePresence>
  );
}
