// frontend/src/components/layout/Header.tsx
// YasFacilite — ترويسة الصفحة: زر القائمة + تبديل اللغة + تبديل الثيم + قائمة المستخدم.

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  Menu,
  Sun,
  Moon,
  Languages,
  LogOut,
  UserCircle2,
  ChevronDown,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useUiStore } from "../../store/uiStore";
import { useAuthStore } from "../../store/authStore";
import { useTheme } from "../../hooks/useTheme";
import { changeLanguage } from "../../i18n";
import { ipcClient } from "../../lib/ipcClient";
import { invalidateAllIpcQueries } from "../../hooks/useIpcQuery";
import { cn } from "../../lib/cn";
import type { Language } from "../../types";

export function Header() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const language = useUiStore((s) => s.language);
  const session = useAuthStore((s) => s.session);
  const clearAuth = useAuthStore((s) => s.clear);
  const { theme, toggle: toggleTheme } = useTheme();

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);

  // إغلاق القوائم عند النقر خارجها
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const handleLanguageChange = async (lang: Language) => {
    setLangMenuOpen(false);
    await changeLanguage(lang);
    try {
      await ipcClient.system.setLanguage({ language: lang });
    } catch {
      // فشل المزامنة مع الـ backend غير حرج.
    }
  };

  const handleLogout = async () => {
    try {
      await ipcClient.auth.logout();
    } catch {
      // نواصل حتى لو فشل الـ logout IPC (قد تكون الجلسة منتهية).
    }
    clearAuth();
    invalidateAllIpcQueries();
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[var(--glass-border)] px-4 yc-glass">
      {/* زر القائمة للشاشات الصغيرة */}
      <button
        type="button"
        onClick={toggleSidebar}
        className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
        aria-label={t("layout.openSidebar")}
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* اللغة */}
      <div className="relative" ref={langMenuRef}>
        <button
          type="button"
          onClick={() => setLangMenuOpen((v) => !v)}
          className="yc-theme-toggle flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
          aria-label={t("layout.switchLanguage")}
        >
          <Languages className="h-4 w-4" />
          <span className="hidden sm:inline">
            {language === "ar" ? "ع" : "FR"}
          </span>
        </button>
        {langMenuOpen && (
          <div className="absolute inline-end-0 mt-2 w-40 rounded-xl yc-glass-strong p-1 animate-fade-in-down">
            <button
              type="button"
              onClick={() => handleLanguageChange("ar")}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-[var(--bg-hover)]",
                language === "ar" && "font-semibold text-[var(--color-accent-600)]"
              )}
            >
              <span>🇩🇿</span>
              {t("layout.languageAr")}
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange("fr")}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-[var(--bg-hover)]",
                language === "fr" && "font-semibold text-[var(--color-accent-600)]"
              )}
            >
              <span>🇫🇷</span>
              {t("layout.languageFr")}
            </button>
          </div>
        )}
      </div>

      {/* الثيم */}
      <button
        type="button"
        onClick={toggleTheme}
        className="yc-theme-toggle rounded-lg p-2"
        aria-label={theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")}
        title={theme === "dark" ? t("layout.lightMode") : t("layout.darkMode")}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* فراغ */}
      <div className="flex-1" />

      {/* قائمة المستخدم */}
      {session && (
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-hover)]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] text-white">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <div className="hidden text-start sm:block">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {session.storeName}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {session.role === "owner"
                  ? t("auth.roleOwner")
                  : t("auth.roleCashier")}
              </p>
            </div>
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          </button>
          {userMenuOpen && (
            <div className="absolute inline-end-0 mt-2 w-56 rounded-xl yc-glass-strong p-1 animate-fade-in-down">
              <div className="border-b border-[var(--glass-border)] px-3 py-2">
                <p className="text-xs text-[var(--text-muted)]">
                  {t("layout.user")}
                </p>
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {session.role === "owner"
                    ? t("auth.roleOwner")
                    : t("auth.roleCashier")}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t("layout.store")}: {session.storeName}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--color-danger-600)] transition-colors hover:bg-[var(--color-danger-100)]"
              >
                <LogOut className="h-4 w-4" />
                {t("auth.logout")}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
