import { useEffect, useState } from "react";
import type { Variants } from "framer-motion";

// ============================================================
// Easing curves (cubic bezier)
// ============================================================
// BezierDefinition في framer-motion هو [number, number, number, number].
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
const EASE_BOUNCE: [number, number, number, number] = [0.34, 1.56, 0.64, 1];

// ============================================================
// Hooks — RTL
// ============================================================

// يرجع true إذا كانت اللغة الحالية RTL.
export function isRTL(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dir === "rtl";
}

// Hook يتابع تغيّر dir (يُحدَّث عند تبديل اللغة).
export function useIsRTL(): boolean {
  const [rtl, setRTL] = useState(false);
  useEffect(() => {
    const update = () => setRTL(document.documentElement.dir === "rtl");
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir"],
    });
    return () => observer.disconnect();
  }, []);
  return rtl;
}

// ============================================================
// Hooks — responsive
// ============================================================

// lg breakpoint (1024px) مطابق لـ tailwind config.
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  return isDesktop;
}

// ============================================================
// Hooks — prefers-reduced-motion (accessibility)
// ============================================================
// ⚡ أداء: مستخدم matchMedia مشترك واحد لكل التطبيق بدل مستمع لكل
// نسخة من الهوك. الشاشات كثيفة المكونات (اقتطاعات: 50 صفًا × 3 أزرار)
// كانت تنشئ ~200 كائن matchMedia ومستمع عند التركيب — بطء ظهور.
type ReducedMotionListener = (reduced: boolean) => void;

const reducedListeners = new Set<ReducedMotionListener>();
let reducedMq: MediaQueryList | null = null;
let reducedState = false;

function ensureReducedMediaQuery(): void {
  if (typeof window === "undefined" || reducedMq) return;
  reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedState = reducedMq.matches;
  reducedMq.addEventListener("change", (e) => {
    reducedState = e.matches;
    for (const listener of reducedListeners) listener(reducedState);
  });
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    ensureReducedMediaQuery();
    return reducedState;
  });

  useEffect(() => {
    ensureReducedMediaQuery();
    setReduced(reducedState);
    const listener: ReducedMotionListener = (value) => setReduced(value);
    reducedListeners.add(listener);
    return () => {
      reducedListeners.delete(listener);
    };
  }, []);

  return reduced;
}

// ============================================================
// Shared Variants — Fade
// ============================================================

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.25, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

// الأكثر استخدامًا للصفحات/البطاقات
export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2, ease: EASE_IN_OUT } },
};

export const fadeInDown: Variants = {
  hidden: { opacity: 0, y: -12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT } },
  exit: { opacity: 0, y: -12, transition: { duration: 0.15 } },
};

export const fadeInScale: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.3, ease: EASE_OUT } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};

// ============================================================
// Scale — Modals, Dialogs
// ============================================================
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.25, ease: EASE_BOUNCE } },
  exit: { opacity: 0, scale: 0.95, transition: { duration: 0.15 } },
};

// ============================================================
// Slide — RTL-aware
// ============================================================

// RTL: يأتي من اليمين (x موجب)؛ LTR: من اليسار (x سالب).
export function slideInFromEdge(rtl: boolean): Variants {
  const x = rtl ? 24 : -24;
  return {
    hidden: { opacity: 0, x },
    show: { opacity: 1, x: 0, transition: { duration: 0.3, ease: EASE_OUT } },
    exit: { opacity: 0, x, transition: { duration: 0.2 } },
  };
}

// انزلاق متّجهي لتدفقات الخطوات (معالج صفحة الطباعة):
//   dir = +1  انتقال للأمام  — المحتوى الجديد يدخل من جهة بداية القراءة
//                             (كما كان slideInFromEdge: RTL من اليمين،
//                             LTR من اليسار) فالإحساس «نتقدّم في التدفق».
//   dir = -1  انتقال للخلف   — الاتجاه المعكوس: يدخل من جهة النهاية
//                             كي يشعر المستخدم أن الخطوة «عادت» لا أن
//                             خطوة جديدة ظهرت (نفس لغة معالجات التنقل).
//   dir = 0   تبديل جانبي    — fade + إزاحة صغيرة عمودية بلا اتجاه.
// كلها تحترم prefers-reduced-motion عبر motionOrStatic في المستدعي.
export function slideInFromEdgeDir(rtl: boolean, dir: 1 | -1 | 0): Variants {
  if (dir === 0) {
    return {
      hidden: { opacity: 0, y: 8 },
      show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: EASE_OUT } },
      exit: { opacity: 0, y: 8, transition: { duration: 0.15 } },
    };
  }
  // للأمام: نفس إشارة slideInFromEdge؛ للخلف: الإشارة المعكوسة.
  const x = dir === 1 ? (rtl ? 24 : -24) : rtl ? -24 : 24;
  return {
    hidden: { opacity: 0, x },
    show: { opacity: 1, x: 0, transition: { duration: 0.3, ease: EASE_OUT } },
    exit: { opacity: 0, x, transition: { duration: 0.2 } },
  };
}

// ============================================================
// Stagger — parent يحرّك الأطفال بتأخير متدرج
// ============================================================
// ⚠️ ملاحظة أداء: staggerChildren يتراكم مع عدد العناصر (0.05 × n).
// مناسب للقوائم الصغيرة (القائمة الجانبية) — أما الجداول الكبيرة
// فتُعرض بلا stagger (انظر SMALL_TABLE_MAX في DataTable).
export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.05,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT } },
};

// ============================================================
// Drawer — RTL-aware (Sidebar)
// ============================================================

// RTL: يخرج من اليمين؛ LTR: من اليسار.
export function drawerVariants(rtl: boolean): Variants {
  const x = rtl ? "100%" : "-100%";
  return {
    hidden: { x },
    show: { x: 0, transition: { duration: 0.35, ease: EASE_OUT } },
    exit: { x, transition: { duration: 0.25, ease: EASE_IN_OUT } },
  };
}

// ============================================================
// Backdrop — Modal/Drawer overlay
// ============================================================
export const backdropVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.25 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

// ============================================================
// Toast
// ============================================================
export const toastVariants: Variants = {
  hidden: { opacity: 0, y: -20, scale: 0.95 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.3, ease: EASE_BOUNCE },
  },
  exit: { opacity: 0, y: -20, scale: 0.95, transition: { duration: 0.2 } },
};

// ============================================================
// Page transition — يُستعمل في AppLayout
// ============================================================
// ⚡ fade سريع جدًا (180ms) وإزاحة صغيرة — الإحساس بالحركة يبقى
// لكن الظهور يبدو فوريًا. الخروج أقصر لأن الصفحة القديمة تُزال
// فورًا (بلا AnimatePresence mode="wait").
export const pageVariants: Variants = {
  hidden: { opacity: 0, y: 4 },
  show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.1, ease: EASE_IN_OUT } },
};

// ============================================================
// Shake — خطأ في النموذج
// ============================================================
export const shakeVariants: Variants = {
  show: { x: 0 },
  shake: {
    x: [0, -6, 6, -4, 4, 0],
    transition: { duration: 0.4, ease: EASE_IN_OUT },
  },
};

// ============================================================
// tapProps — يُستعمل كـ spread على motion.button
// ============================================================
// مثال: <motion.button {...tapProps} onClick={...} />
export const tapProps = {
  whileTap: { scale: 0.96 },
  whileHover: { scale: 1.02 },
  transition: { duration: 0.15 },
};

// ============================================================
// motionOrStatic — يرجع variants بلا حركة لو المستخدم يفضّل تقليل الحركة
// ============================================================
export function motionOrStatic(variants: Variants, reduced: boolean): Variants {
  if (!reduced) return variants;
  return {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { duration: 0.01 } },
    exit: { opacity: 0, transition: { duration: 0.01 } },
  };
}
