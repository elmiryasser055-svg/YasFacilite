// src/components/layout/Navbar.tsx
// YasFacilite — شريط التنقّل العلوي (Navbar) — بديل القائمة الجانبية.
//
// الفكرة: بدل شريط جانبي دائم يستهلك عرضًا من الشاشة، شريط تنقّل أفقي
// عائم أعلى الصفحة «ينتظر التحويم»:
//   - في الوضع العادي يظهر مؤشر زجاجي صغير في منتصف أعلى الشاشة
//     (الشعار + اسم الصفحة الحالية + سهم) — هو منطقة الـ hover.
//   - عند التحويم فوقه ينزلق الشريط للأسفل بحركة spring ناعمة —
//     مستطيل زجاجي بشفافية متوسطة تُرى الصفحة من خلفه.
//   - عند التحويم فوق أي عنصر: خلفية تظهر بنعومة (200ms) + الأيقونة
//     تكبر + العنصر يرتفع ميليمترات بحركة spring — وأثناء التنقّل
//     ينتقل مؤشر العنصر النشط (layoutId) بين العناصر بانزلاق ناعم.
//   - يُغلق تلقائيًا عند مغادرة المؤشر منطقته (بتأخير قصير يمنع الوميض
//     عند عبور الفجوة بين المؤشر والشريط)، وبمفتاح Escape، وبالنقر
//     خارجها (وهو أساس دعم اللمس حيث لا يوجد mouseleave).
//
// يحمل نفس عناصر القائمة الجانبية السابقة:
//   عناصر التنقّل بنفس الصلاحيات + الثيم + اللغة + بطاقة المستخدم
//   + تسجيل الخروج (بتأكيد ConfirmDialog).
//
// ملاحظات تقنية:
//   - الغلاف الخارجي pointer-events-none والتفعيل على المؤشر والشريط
//     فقط — حتى لا يحجب الغلاف الشفاف نقرات محتوى الصفحة في منطقته.
//     React يحاكي onMouseEnter/onMouseLeave عبر شجرة المكوّنات، فتعمل
//     على الغلاف حتى مع pointer-events-none (الأحداث تأتي من أبنائه
//     المفعّلين pointer-events وتتصاعد إليه).
//   - ConfirmDialog خارج أي عنصر عليه backdrop-filter أو transform:
//     كلاهما يجعل position:fixed يحتسب بُعده من العنصر لا من الشاشة
//     (نفس ملاحظة Sidebar السابقة).
//   - الشريط قابل للتمرير أفقيًا بلا شريط تمرير مرئي عند النوافذ
//     الضيقة (scrollbar-width: none + [&::-webkit-scrollbar]:hidden)،
//   - تحت عرض xl تختفي كتابة العناصر وتبقى الأيقونات (title بكل
//     عنوان) — واسم الصفحة الحالية يبقى ظاهرًا في المؤشر الصغير.

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  Crown,
  Languages,
  LogOut,
  Moon,
  Sun,
  User,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { NAV_ITEMS } from "./navConfig";
import type { NavItem } from "./navConfig";
import { useUiStore } from "../../store/uiStore";
import { useAuthStore } from "../../store/authStore";
import { useTheme } from "../../hooks/useTheme";
import { changeLanguage } from "../../i18n";
import { ipcClient } from "../../lib/ipcClient";
import { invalidateAllIpcQueries } from "../../hooks/useIpcQuery";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { cn } from "../../lib/cn";
import type { Language } from "../../types";
import {
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";
import Logo from "../../../public/yasfacilite-col.png";

// ============================================================
// Easing — نفس منحنيات lib/animations (BezierDefinition = tuple)
// ============================================================
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

// ============================================================
// Variants — ظهور/اختفاء الشريط وعناصره
// ============================================================

// الشريط: ينزلق من الأعلى مع تقلص بسيط، وبعده تظهر العناصر stagger خفيف
const navbarVariants: Variants = {
  hidden: { opacity: 0, y: -14, scale: 0.97 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 380,
      damping: 30,
      staggerChildren: 0.025,
      delayChildren: 0.04,
    },
  },
  // الخروج ككتلة واحدة سريعة — بلا stagger
  exit: {
    opacity: 0,
    y: -10,
    scale: 0.98,
    transition: { duration: 0.18, ease: EASE_IN_OUT },
  },
};

// عنصر التنقّل الواحد — بلا exit: يختفي مع الشريط ككتلة واحدة
const navItemVariants: Variants = {
  hidden: { opacity: 0, y: -6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } },
};

// تأخير الإغلاق بعد مغادرة المؤشر — يمنع الوميض عند عبور الفجوة
// بين المؤشر الصغير والشريط (pointer-events-none هناك)
const CLOSE_DELAY_MS = 280;

export function Navbar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const session = useAuthStore((s) => s.session);
  const clearAuth = useAuthStore((s) => s.clear);
  const { theme, toggle: toggleTheme } = useTheme();

  // حالة الظهور — تُفتح بالتحويم فوق المؤشر وتُغلق بمغادرة منطقته
  const [open, setOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // نوع المؤشر الأخير فوق زر الفتح — اللمس يبدّل بالضغط، الماوس لا
  // يُغلق بالنقر (حتى لا يُغلق الشريط تحت المؤشر فيعيد فتحه فوميض)
  const lastPointerType = useRef<string>("mouse");
  const reduced = usePrefersReducedMotion();

  const isOwner = session?.role === "owner";

  // ─── العناصر الظاهرة حسب الصلاحيات — نفس منطق Sidebar السابق ───
  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.enabled) return false;
    if (!item.requiredPermissions || item.requiredPermissions.length === 0)
      return true;
    if (!session) return false;
    if (session.role === "owner") return true;
    return item.requiredPermissions.some((p) =>
      session.permissions.includes(p)
    );
  });

  // اسم الصفحة الحالية — يظهر داخل المؤشر الصغير
  const activeItem = visibleItems.find((i) =>
    location.pathname.startsWith(i.path)
  );
  const activeLabel = activeItem ? t(activeItem.labelKey) : t("common.appName");

  // ─── فتح/إغلاق بتأخير قصير — يمنع الوميض عند عبور الفجوة ───
  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      closeTimer.current = null;
    }, CLOSE_DELAY_MS);
  }, [cancelClose]);

  // تنظيف المؤقّت عند التفكيك
  useEffect(() => () => cancelClose(), [cancelClose]);

  // Escape يغلق الشريط
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // النقر خارج منطقة الشريط يغلقه — أساس دعم اللمس أيضًا
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        rootRef.current &&
        e.target instanceof Node &&
        !rootRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // ─── اللغة — نفس منطق Sidebar السابق ───
  const handleLanguageChange = async (lang: Language) => {
    if (lang === language) return;
    await changeLanguage(lang);
    // 🔧 تحديث uiStore (والتخزين المحلي) — بدونه يبقى language قديمًا
    //   فيمنع الشرط أعلاه تغيير اللغة مرة أخرى.
    setLanguage(lang);
    try {
      await ipcClient.system.setLanguage({ language: lang });
    } catch {
      // فشل المزامنة مع الـ backend غير حرج.
    }
  };

  // ─── تسجيل الخروج — يُنفَّذ فقط بعد تأكيد المستخدم عبر ConfirmDialog ───
  const handleLogout = async () => {
    try {
      await ipcClient.auth.logout();
    } catch {
      // نواصل حتى لو فشل الـ logout IPC (قد تكون الجلسة منتهية).
    }
    clearAuth();
    invalidateAllIpcQueries();
    setLogoutOpen(false);
    navigate("/login", { replace: true });
  };

  // ─── زجاجية متوسطة الشفافية — تُرى الصفحة من خلف الشريط بوضوح ───
  const glassStyle: CSSProperties = {
    background:
      theme === "dark" ? "rgb(2 32 51 / 0.72)" : "rgb(255 255 255 / 0.62)",
    backdropFilter: "blur(22px) saturate(170%)",
    WebkitBackdropFilter: "blur(22px) saturate(170%)",
    border: "1px solid var(--glass-border)",
  };

  return (
    <>
      {/* الغلاف: fixed أعلى الشاشة وpointer-events-none عليه كليًا —
          التفعيل على المؤشر والشريط فقط حتى لا يحجب الغلاف الشفاف
          نقرات محتوى الصفحة في منطقته. z-40 مثل Sidebar السابق:
          أدناه Modal/ConfirmDialog (z-50) وأعلاه PageTransitionBar
          (z-70) فلا يظلم أي منها. */}
      <div
        ref={rootRef}
        className="pointer-events-none fixed inset-x-0 top-0 z-40 flex flex-col items-center px-2"
        onMouseEnter={() => {
          cancelClose();
          setOpen(true);
        }}
        onMouseLeave={scheduleClose}
      >
        {/* ── المؤشر الذي ينتظر hover: شعار + اسم الصفحة الحالية + سهم ── */}
        <motion.button
          type="button"
          onPointerDown={(e) => {
            lastPointerType.current = e.pointerType;
          }}
          onClick={() => {
            // اللمس: لا hover — النقر يبدّل الحالة.
            // الماوس: التحويم يفتح، والنقر لا يغلق.
            if (lastPointerType.current === "touch") {
              setOpen((v) => !v);
            } else if (!open) {
              cancelClose();
              setOpen(true);
            }
          }}
          whileHover={reduced ? undefined : { scale: 1.03 }}
          whileTap={reduced ? undefined : { scale: 0.96 }}
          aria-expanded={open}
          aria-label={t("layout.appNav")}
          title={t("layout.openSidebar")}
          className="pointer-events-auto flex h-10 items-center gap-2.5 rounded-full ps-3 pe-3.5"
          style={{
            ...glassStyle,
            boxShadow: "var(--shadow-md), var(--glass-highlight)",
          }}
        >
          <img src={Logo} alt="YasFacilite" className="h-6 w-auto" />
          <span className="max-w-[180px] truncate text-sm font-semibold text-[var(--text-primary)]">
            {activeLabel}
          </span>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={
              reduced
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 300, damping: 25 }
            }
            className="flex items-center justify-center text-[var(--text-muted)]"
          >
            <ChevronDown className="h-4 w-4" strokeWidth={2} />
          </motion.span>
        </motion.button>

        {/* ── الشريط نفسه — يظهر عند التحويم بحركة spring ناعمة ── */}
        <AnimatePresence>
          {open && (
            <motion.nav
              key="navbar"
              variants={motionOrStatic(navbarVariants, reduced)}
              initial="hidden"
              animate="show"
              exit="exit"
              aria-label={t("layout.appNav")}
              className="pointer-events-auto mt-1.5 flex max-w-[calc(100vw-16px)] items-center gap-0.5 overflow-x-auto rounded-[var(--radius-xl)] p-1.5 [&::-webkit-scrollbar]:hidden"
              style={{
                ...glassStyle,
                boxShadow: "var(--shadow-xl), var(--glass-highlight)",
                scrollbarWidth: "none",
              }}
            >
              {visibleItems.map((item) => (
                <NavbarItem
                  key={item.path}
                  item={item}
                  active={activeItem?.path === item.path}
                  reduced={reduced}
                />
              ))}

              {/* فاصل بين عناصر التنقّل ومجموعة الأدوات */}
              <div
                aria-hidden
                className="mx-1 h-7 w-px shrink-0"
                style={{ background: "var(--border-medium)" }}
              />

              {/* الثيم — نفس تبديل Sidebar السابق (AnimatePresence للسهم) */}
              <motion.button
                type="button"
                onClick={toggleTheme}
                whileTap={reduced ? undefined : { scale: 0.9 }}
                whileHover={reduced ? undefined : { scale: 1.08 }}
                title={
                  theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
                }
                aria-label={
                  theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
                }
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
                    transition={
                      reduced ? { duration: 0.01 } : { duration: 0.2 }
                    }
                    className="flex items-center justify-center"
                  >
                    {theme === "dark" ? (
                      <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    ) : (
                      <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              {/* اللغة: مفتاحان ar/fr — نفس عنصر Sidebar السابق بصيغة مدمجة */}
              <div
                className="flex shrink-0 items-center gap-1 rounded-full p-1"
                style={{ background: "var(--bg-hover)" }}
              >
                <Languages
                  className="ms-1.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                />
                {(["ar", "fr"] as Language[]).map((lang) => (
                  <motion.button
                    key={lang}
                    type="button"
                    onClick={() => handleLanguageChange(lang)}
                    whileTap={reduced ? undefined : { scale: 0.95 }}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-medium transition-all",
                      language === lang
                        ? "text-white dark:text-[var(--color-gray-0)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                    style={
                      language === lang
                        ? {
                            background:
                              "linear-gradient(135deg, var(--color-primary-600), var(--color-primary-700))",
                          }
                        : undefined
                    }
                  >
                    {lang === "ar"
                      ? t("layout.languageAr")
                      : t("layout.languageFr")}
                  </motion.button>
                ))}
              </div>

              {/* بطاقة المستخدم — الاسم يظهر على الشاشات العريضة (xl) */}
              {session && (
                <div
                  className="ms-1 flex shrink-0 items-center gap-2 rounded-full p-1 pe-3"
                  style={{ background: "var(--bg-hover)" }}
                  title={`${session.storeName} — ${
                    isOwner ? t("auth.roleOwner") : t("auth.roleCashier")
                  }`}
                >
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={{ background: "var(--color-primary-100)" }}
                  >
                    {isOwner ? (
                      <Crown
                        className="h-3.5 w-3.5 text-[var(--color-primary-700)]"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <User
                        className="h-3.5 w-3.5 text-[var(--color-primary-700)]"
                        strokeWidth={1.75}
                      />
                    )}
                  </div>
                  <p className="hidden max-w-[120px] truncate text-xs font-medium text-[var(--text-primary)] xl:block">
                    {session.storeName}
                  </p>
                </div>
              )}

              {/* تسجيل الخروج */}
              <motion.button
                type="button"
                onClick={() => setLogoutOpen(true)}
                whileTap={reduced ? undefined : { scale: 0.92 }}
                whileHover={reduced ? undefined : { scale: 1.05 }}
                title={t("auth.logout")}
                aria-label={t("auth.logout")}
                className="me-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-danger-500)] transition-colors hover:bg-[var(--color-danger-100)] hover:text-[var(--color-danger-600)]"
              >
                <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </motion.button>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>

      {/* تأكيد تسجيل الخروج — خارج الغلاف الحاوي للمؤشر والشريط:
          Modal بلا portal، وعنصر fixed داخل عنصر عليه backdrop-filter
          أو transform يظل محصورًا داخله بدل تغطية الشاشة كلها
          (نفس ملاحظة Sidebar السابقة). */}
      <ConfirmDialog
        open={logoutOpen}
        title={t("auth.logout")}
        description={t("sidebar.logoutConfirm")}
        confirmLabel={t("auth.logout")}
        cancelLabel={t("common.cancel")}
        variant="danger"
        onConfirm={handleLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </>
  );
}

// ============================================================
// عنصر تنقّل واحد
// ============================================================
// - خلفية التحويم: تظهر بنعومة عبر transition-opacity (200ms)
//   + الأيقونة تكبر (group-hover) + العنصر يرتفع بـ whileHover spring.
// - العنصر النشط: خلفية layoutId مشتركة "navbar-active-pill" —
//   تنتقل بين العناصر بانزلاق spring عند كل تنقّل بدل الظهور/الاختفاء.
// - تحت عرض xl تُخفى الكتابة وتبقى الأيقونة (العنوان في title).
function NavbarItem({
  item,
  active,
  reduced,
}: {
  item: NavItem;
  active: boolean;
  reduced: boolean;
}) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const label = t(item.labelKey);

  return (
    <motion.div
      variants={motionOrStatic(navItemVariants, reduced)}
      className="group relative shrink-0"
      whileHover={reduced ? undefined : { y: -1.5 }}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
    >
      {/* خلفية التحويم — للعناصر غير النشطة */}
      {!active && (
        <span
          aria-hidden
          className="absolute inset-0 rounded-full opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{ background: "var(--bg-hover)" }}
        />
      )}
      {/* خلفية العنصر النشط — تنتقل بنعومة بين العناصر */}
      {active && (
        <motion.span
          layoutId="navbar-active-pill"
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "linear-gradient(135deg, var(--color-primary-600), var(--color-primary-700))",
            boxShadow:
              "0 4px 14px rgb(0 41 65 / 0.30), inset 0 1px 0 rgb(255 255 255 / 0.18)",
          }}
          transition={
            reduced
              ? { duration: 0.01 }
              : { type: "spring", stiffness: 420, damping: 32 }
          }
        />
      )}
      <NavLink
        to={item.path}
        title={label}
        className={cn(
          "relative z-10 flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors duration-200",
          active
            ? "text-white dark:text-[var(--color-gray-0)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        )}
      >
        <Icon
          className={cn(
            "h-[18px] w-[18px] shrink-0 transition-transform duration-200",
            !reduced && "group-hover:scale-110",
            active && "scale-110"
          )}
          strokeWidth={1.75}
        />
        <span className="hidden whitespace-nowrap xl:inline">{label}</span>
      </NavLink>
    </motion.div>
  );
}
