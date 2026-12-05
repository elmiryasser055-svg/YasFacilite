// frontend/src/components/layout/Sidebar.tsx
// YasFacilite — القائمة الجانبية (بتصميم YasStore)
//   - الجوال (< lg): drawer يتحكم به uiStore.sidebarOpen
//   - الديسكتوب (≥ lg): ثابت + قابل للطي (76px / 240px)
//   - يحتوي: الثيم، اللغة، بطاقة المستخدم، تسجيل الخروج
//
// تحسينات Framer Motion:
//   - motion.aside بـ fadeIn (opacity فقط) — لا يتداخل مع CSS translate-x
//     الذي يتحكم في drawer على الجوال.
//   - transition-property مقصور على width, transform (inline style) لتفادي
//     double-transition مع Framer Motion على opacity.
//   - AnimatePresence للـ backdrop على الجوال (fade).
//   - AnimatePresence لتبديل أيقونة الثيم (Sun/Moon) بـ rotation + scale.
//   - staggerContainer/staggerItem لعناصر التنقّل (تظهر بتتابع).
//   - layoutId="sidebar-active-dot" — المؤشر النشط ينتقل بنعومة بين العناصر
//     (spring physics) بدل الظهور/الاختفاء المفاجئ.
//   - whileTap/whileHover على كل الأزرار.
//   - احترام prefers-reduced-motion.

import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  X,
  Crown,
  User,
  LogOut,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { NAV_ITEMS } from "./navConfig";
import { useUiStore } from "../../store/uiStore";
import { useAuthStore } from "../../store/authStore";
import { useTheme } from "../../hooks/useTheme";
import { changeLanguage } from "../../i18n";
import { ipcClient } from "../../lib/ipcClient";
import { invalidateAllIpcQueries } from "../../hooks/useIpcQuery";
import { cn } from "../../lib/cn";
import { ConfirmDialog } from "../ui";
import type { Language } from "../../types";
import {
  backdropVariants,
  fadeIn,
  staggerContainer,
  staggerItem,
  usePrefersReducedMotion,
  motionOrStatic,
} from "../../lib/animations";
import imageLogo from "../../../public/yasfacilite.png";
import Logo from "../../../public/yasfacilite-col.png";

export function Sidebar() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const session = useAuthStore((s) => s.session);
  const clearAuth = useAuthStore((s) => s.clear);
  const { theme, toggle: toggleTheme } = useTheme();

  // الطي يؤثر على الديسكتوب فقط (على الجوال الـ drawer دائماً كامل)
  const [collapsed, setCollapsed] = useState(false);
  // تأكيد تسجيل الخروج — ConfirmDialog داخلي بدل window.confirm
  const [logoutOpen, setLogoutOpen] = useState(false);
  const reduced = usePrefersReducedMotion();

  const isOwner = session?.role === "owner";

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

  // ─── اللغة ───
  // ⚠️ يجب استدعاء setLanguage بعد changeLanguage: changeLanguage يبدّل
  //   i18next واتجاه الصفحة فقط، أما setLanguage فيحدّث حالة uiStore
  //   (تُفعّل الأزرار النشطة) ويكتب localStorage (تُستعاد بعد إعادة التشغيل).
  //   بدونه يبقى language قديماً فيمنع الشرط (lang === language) أي تبديل لاحق.
  const handleLanguageChange = async (lang: Language) => {
    if (lang === language) return;
    await changeLanguage(lang);
    setLanguage(lang);
    try {
      await ipcClient.system.setLanguage({ language: lang });
    } catch {
      // فشل المزامنة مع الـ backend غير حرج.
    }
  };

  // ─── تسجيل الخروج ───
  // التأكيد عبر ConfirmDialog الداخلي بدل window.confirm: حوار المتصفح
  // الأصلي غير موثوق داخل Electron (قد لا يظهر أو يُرجع false فوراً)،
  // وما كان يجعل الزر يبدو معطلاً — لا شيء يُنفَّذ بعده.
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

  // كلاسات تُطبَّق على الديسكتوب فقط عند الطي
  const hideWhenCollapsed = collapsed ? "lg:hidden" : "";
  const centerWhenCollapsed = collapsed ? "lg:justify-center" : "";

  const iconBtn =
    "flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

  // —— variants —— //
  // fadeIn يحرّك opacity فقط، فلا يتداخل مع CSS translate-x (drawer على الجوال).
  const asideVariants = motionOrStatic(fadeIn, reduced);
  const navVariants = motionOrStatic(staggerContainer, reduced);
  const itemVariants = motionOrStatic(staggerItem, reduced);
  const backdropV = motionOrStatic(backdropVariants, reduced);

  return (
    <>
      {/* Backdrop على الشاشات الصغيرة — fade عبر AnimatePresence */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            variants={backdropV}
            initial="hidden"
            animate="show"
            exit="exit"
            className="fixed inset-0 z-30 bg-[rgb(0_41_65_/_0.45)] backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      <motion.aside
        variants={asideVariants}
        initial="hidden"
        animate="show"
        className={cn(
          "fixed inset-y-0 start-0 z-40 flex w-72 flex-col border-e duration-300 ease-out",
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          collapsed ? "lg:w-[76px]" : "lg:w-60",
          "yc-glass border-[var(--glass-border)]",
          sidebarOpen
            ? "translate-x-0"
            : "max-lg:-translate-x-full rtl:max-lg:translate-x-full"
        )}
        // transition-property مقصور على width + transform فقط لتفادي
        // double-transition مع Framer Motion على opacity.
        style={{
          boxShadow: "var(--shadow-xs)",
          transitionProperty: "width, transform",
        }}
        aria-label={t("layout.sidebar")}
      >
        {/* Header / Logo */}
        <div
          className="relative flex items-center border-b"
          style={{ borderColor: "var(--border-light)" }}
        >
          <img
            src={imageLogo}
            alt="YasFacilite"
            className={cn("flex-shrink-0", collapsed && "lg:hidden")}
          />
          {collapsed && (
            <img
              src={Logo}
              alt="YasFacilite"
              className="hidden flex-shrink-0 lg:block"
            />
          )}

          {/* زر إغلاق للجوال */}
          <motion.button
            type="button"
            onClick={() => setSidebarOpen(false)}
            whileTap={{ scale: 0.9 }}
            whileHover={{ backgroundColor: "var(--bg-hover)" }}
            className="absolute end-2 top-2 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
            aria-label={t("layout.closeSidebar")}
          >
            <X className="h-5 w-5" />
          </motion.button>
        </div>

        {/* Toggle theme + collapse */}
        <div
          className={cn(
            "flex items-center justify-between gap-1 border-b p-2",
            collapsed && "lg:flex-col lg:justify-center"
          )}
          style={{ borderColor: "var(--border-light)" }}
        >
          <motion.button
            type="button"
            onClick={toggleTheme}
            whileTap={{ scale: 0.9 }}
            whileHover={reduced ? undefined : { scale: 1.1 }}
            title={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
            aria-label={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
            className={iconBtn}
          >
            {/* تبديل أيقونة الثيم بـ AnimatePresence — rotation + scale */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
                transition={reduced ? { duration: 0.01 } : { duration: 0.2 }}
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

          {/* زر الطي: ديسكتوب فقط */}
          <motion.button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            whileTap={{ scale: 0.9 }}
            whileHover={reduced ? undefined : { scale: 1.1 }}
            title={
              collapsed ? t("sidebar.expandMenu") : t("sidebar.collapseMenu")
            }
            className={cn(iconBtn, "max-lg:hidden")}
          >
            <motion.span
              animate={{ rotate: collapsed ? 180 : 0 }}
              transition={reduced ? { duration: 0.01 } : { duration: 0.3 }}
              className="flex items-center justify-center"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </motion.span>
          </motion.button>
        </div>

        {/* Navigation — stagger عند التحميل */}
        <motion.nav
          variants={navVariants}
          initial="hidden"
          animate="show"
          className="flex-1 overflow-y-auto overflow-x-hidden p-3"
        >
          <ul className="space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const label = t(item.labelKey);
              return (
                <motion.li key={item.path} variants={itemVariants}>
                  <NavLink
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      cn(
                        "yc-sidebar-item",
                        centerWhenCollapsed,
                        isActive && "active"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn(
                            "h-[18px] w-[18px] flex-shrink-0 transition-transform",
                            isActive && "scale-110"
                          )}
                          strokeWidth={1.75}
                        />
                        <span
                          className={cn(
                            "flex-1 truncate whitespace-nowrap",
                            hideWhenCollapsed
                          )}
                        >
                          {label}
                        </span>
                        {isActive && (
                          <motion.span
                            layoutId="sidebar-active-dot"
                            className={cn(
                              "ms-auto h-1.5 w-1.5 flex-shrink-0 rounded-full bg-white",
                              hideWhenCollapsed
                            )}
                            transition={
                              reduced
                                ? { duration: 0.01 }
                                : { type: "spring", stiffness: 400, damping: 30 }
                            }
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </motion.li>
              );
            })}
          </ul>
        </motion.nav>

        {/* Divider */}
        <div className="yc-divider mx-3" />

        {/* Footer: Language + User info + Logout */}
        <div className="p-3">
          {/* اللغة: مفتاحان ar/fr عند التوسيع، وزر واحد يبدّل عند الطي */}
          <div className="mb-3">
            <div
              className={cn(
                "flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-hover)] p-1",
                collapsed && "lg:hidden"
              )}
            >
              <Languages className="mx-1.5 h-4 w-4 flex-shrink-0 text-[var(--text-muted)]" />
              {(["ar", "fr"] as Language[]).map((lang) => (
                <motion.button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  whileTap={{ scale: 0.95 }}
                  className={cn(
                    "flex-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition-all",
                    language === lang
                      ? "bg-[var(--color-primary-600)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {lang === "ar" ? t("layout.languageAr") : t("layout.languageFr")}
                </motion.button>
              ))}
            </div>
            {collapsed && (
              <motion.button
                type="button"
                onClick={() =>
                  handleLanguageChange(language === "ar" ? "fr" : "ar")
                }
                whileTap={{ scale: 0.9 }}
                title={t("layout.switchLanguage")}
                className={cn(iconBtn, "mx-auto hidden w-full text-xs font-bold lg:flex")}
              >
                {language === "ar" ? "ع" : "FR"}
              </motion.button>
            )}
          </div>

          {session && (
            <div
              className={cn(
                "mb-3 flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--bg-hover)] p-2",
                centerWhenCollapsed
              )}
              title={collapsed ? session.storeName : undefined}
            >
              <div
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--color-primary-100)" }}
              >
                {isOwner ? (
                  <Crown
                    className="h-4 w-4 text-[var(--color-primary-700)]"
                    strokeWidth={1.75}
                  />
                ) : (
                  <User
                    className="h-4 w-4 text-[var(--color-primary-700)]"
                    strokeWidth={1.75}
                  />
                )}
              </div>
              <div className={cn("min-w-0 flex-1", hideWhenCollapsed)}>
                <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {session.storeName}
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  {isOwner ? t("auth.roleOwner") : t("auth.roleCashier")}
                </p>
              </div>
            </div>
          )}

          <motion.button
            type="button"
            onClick={() => setLogoutOpen(true)}
            whileTap={{ scale: 0.96 }}
            whileHover={{ backgroundColor: "var(--color-danger-100)" }}
            title={collapsed ? t("auth.logout") : undefined}
            className={cn(
              "flex w-full items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium text-[var(--color-danger-500)] transition-all hover:bg-[var(--color-danger-100)]",
              centerWhenCollapsed
            )}
          >
            <LogOut className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
            <span className={hideWhenCollapsed}>{t("auth.logout")}</span>
          </motion.button>
        </div>
      </motion.aside>

      {/* تأكيد تسجيل الخروج — خارج motion.aside (لأن fixed داخل عنصر
          مُحوَّل بـ transform يُحبَس داخل حدود الـ aside). */}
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
