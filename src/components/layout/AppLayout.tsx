import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Navbar } from "./Navbar";
import { PageTransitionBar } from "./PageTransitionBar";
import { PageLoader } from "../ui/PageLoader";
import {
  pageVariants,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";

export function AppLayout() {
  const location = useLocation();
  const reduced = usePrefersReducedMotion();
  const variants = motionOrStatic(pageVariants, reduced);

  return (
    <div className="flex min-h-screen w-full flex-col">
      {/* شريط تقدم علوي رفيع عند كل تنقل — إحساس فوري بالاستجابة */}
      <PageTransitionBar />
      {/* شريط التنقّل العلوي العائم (بديل القائمة الجانبية) — مخفي
          افتراضيًا وينتظر التحويم فوق المؤشر أعلى الشاشة، وعند ظهوره
          يطفو فوق المحتوى بشفافية متوسطة دون أن يزيحه */}
      <Navbar />
      <main className="min-w-0 flex-1 overflow-x-hidden p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          {/* ⚡ بلا AnimatePresence mode="wait": كان الانتقال ينتظر انتهاء
              أنيميشن خروج الصفحة القديمة (150ms) قبل تركيب الصفحة الجديدة
              — وقبل بدء تحميل chunk وبدء جلب بياناتها. هذا تأخير متسلسل
              كان يُشعرك ببطء ظهور الصفحات (الأوضح: شاشة الاقتطاعات).
              الآن: الصفحة القديمة تُزال فورًا والجديدة تُركَّب فورًا مع
              fade-in سريع (180ms) فقط — والحركة تبقى احترافية. */}
          <motion.div
            key={location.pathname}
            variants={variants}
            initial="hidden"
            animate="show"
          >
            {/* تحميل الصفحات كسولًا — يعادل loading.tsx في Next.js:
                عند التنقل تُحمّل chunk الصفحة الجديدة وتُعرض شاشة
                تحميل عصرية داخل منطقة المحتوى فقط، بينما يبقى شريط
                التنقّل العلوي ثابتًا بلا وميض.
                عمليًا لن تظهر شاشة التحميل غالبًا لأن chunks الصفحات
                تُسخَّن مسبقًا أثناء فراغ المحرك (انظر usePreloadPages
                في App.tsx). */}
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
