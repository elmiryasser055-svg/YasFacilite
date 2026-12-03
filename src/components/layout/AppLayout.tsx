
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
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
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}