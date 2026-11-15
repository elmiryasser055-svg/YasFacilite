// frontend/src/components/layout/Sidebar.tsx
// YasFacilite — القائمة الجانبية (بتصميم YasStore)
//  - الجوال (< lg): drawer يتحكم به uiStore.sidebarOpen
//  - الديسكتوب (≥ lg): ثابت + قابل للطي (76px / 240px)
//  - يحتوي: الثيم، اللغة، بطاقة المستخدم، تسجيل الخروج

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
import { NAV_ITEMS } from "./navConfig";
import { useUiStore } from "../../store/uiStore";
import { useAuthStore } from "../../store/authStore";
import { useTheme } from "../../hooks/useTheme";
import { changeLanguage } from "../../i18n";
import { ipcClient } from "../../lib/ipcClient";
import { invalidateAllIpcQueries } from "../../hooks/useIpcQuery";
import { cn } from "../../lib/cn";
import type { Language } from "../../types";
import imageLogo from "../../../public/assets/yasfacilite.png";
import Logo from "../../../public/assets/yasfacilite-col.png";

export function Sidebar() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const language = useUiStore((s) => s.language);
  const session = useAuthStore((s) => s.session);
  const clearAuth = useAuthStore((s) => s.clear);
  const { theme, toggle: toggleTheme } = useTheme();

  // الطي يؤثر على الديسكتوب فقط (على الجوال الـ drawer دائماً كامل)
  const [collapsed, setCollapsed] = useState(false);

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
  const handleLanguageChange = async (lang: Language) => {
    if (lang === language) return;
    await changeLanguage(lang);
    try {
      await ipcClient.system.setLanguage({ language: lang });
    } catch {
      // فشل المزامنة مع الـ backend غير حرج.
    }
  };

  // ─── تسجيل الخروج ───
  const handleLogout = async () => {
    // استبدله بـ confirm من confirmStore إن وُجد عندك (كما في YasStore)
    if (!window.confirm(t("sidebar.logoutConfirm"))) return;
    try {
      await ipcClient.auth.logout();
    } catch {
      // نواصل حتى لو فشل الـ logout IPC (قد تكون الجلسة منتهية).
    }
    clearAuth();
    invalidateAllIpcQueries();
    navigate("/login", { replace: true });
  };

  // كلاسات تُطبَّق على الديسكتوب فقط عند الطي
  const hideWhenCollapsed = collapsed ? "lg:hidden" : "";
  const centerWhenCollapsed = collapsed ? "lg:justify-center" : "";

  const iconBtn =
    "flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

  return (
    <>
      {/* Backdrop على الشاشات الصغيرة */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[rgb(0_41_65_/_0.45)] backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 start-0 z-40 flex w-72 flex-col border-e transition-all duration-300 ease-out",
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          collapsed ? "lg:w-[76px]" : "lg:w-60",
          "yc-glass border-[var(--glass-border)]",
          sidebarOpen
            ? "translate-x-0"
            : "max-lg:-translate-x-full rtl:max-lg:translate-x-full"
        )}
        style={{ boxShadow: "var(--shadow-xs)" }}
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
              className="hidden w-12  h-auto m-auto  lg:block"
            />
          )}

          {/* زر إغلاق للجوال */}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="absolute end-2 top-2 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
            aria-label={t("layout.closeSidebar")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toggle theme + collapse */}
        <div
          className={cn(
            "flex items-center justify-between gap-1 border-b p-2",
            collapsed && "lg:flex-col lg:justify-center"
          )}
          style={{ borderColor: "var(--border-light)" }}
        >
          <button
            type="button"
            onClick={toggleTheme}
            title={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
            aria-label={
              theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")
            }
            className={iconBtn}
          >
            <span
              key={theme}
              className="flex items-center justify-center animate-fade-in-scale"
            >
              {theme === "dark" ? (
                <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </span>
          </button>

          {/* زر الطي: ديسكتوب فقط */}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={
              collapsed ? t("sidebar.expandMenu") : t("sidebar.collapseMenu")
            }
            className={cn(iconBtn, "max-lg:hidden")}
          >
            <span
              className="flex items-center justify-center transition-transform duration-300"
              style={{ transform: collapsed ? "rotate(180deg)" : "rotate(0deg)" }}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden p-3">
          <ul className="space-y-1">
            {visibleItems.map((item, index) => {
              const Icon = item.icon;
              const label = t(item.labelKey);
              return (
                <li
                  key={item.path}
                  className="animate-slide-in-right"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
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
                          <span
                            className={cn(
                              "ms-auto h-1.5 w-1.5 flex-shrink-0 rounded-full bg-white",
                              hideWhenCollapsed
                            )}
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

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
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={cn(
                    "flex-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition-all",
                    language === lang
                      ? "bg-[var(--color-primary-600)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {lang === "ar" ? t("layout.languageAr") : t("layout.languageFr")}
                </button>
              ))}
            </div>
            {collapsed && (
              <button
                type="button"
                onClick={() =>
                  handleLanguageChange(language === "ar" ? "fr" : "ar")
                }
                title={t("layout.switchLanguage")}
                className={cn(iconBtn, "mx-auto hidden w-full text-xs font-bold lg:flex")}
              >
                {language === "ar" ? "ع" : "FR"}
              </button>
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

          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? t("auth.logout") : undefined}
            className={cn(
              "flex w-full items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium text-[var(--color-danger-500)] transition-all hover:bg-[var(--color-danger-100)]",
              centerWhenCollapsed
            )}
          >
            <LogOut className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
            <span className={hideWhenCollapsed}>{t("auth.logout")}</span>
          </button>
        </div>
      </aside>
    </>
  );
}