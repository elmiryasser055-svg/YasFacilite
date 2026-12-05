import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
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
    <div className="flex min-h-screen w-full">
      {/* شريط تقدم علوي رفيع عند كل تنقل — إحساس فوري بالاستجابة */}
      <PageTransitionBar />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-x-hidden p-4 md:p-6">
          <div className="mx-auto max-w-7xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                variants={variants}
                initial="hidden"
                animate="show"
                exit="exit"
              >
                {/* تحميل الصفحات كسولًا — يعادل loading.tsx في Next.js:
                    عند التنقل تُحمّل chunk الصفحة الجديدة وتُعرض شاشة
                    تحميل عصرية داخل منطقة المحتوى فقط، بينما تبقى
                    القائمة الجانبية والترويسة ثابتتين بلا وميض. */}
                <Suspense fallback={<PageLoader />}>
                  <Outlet />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
