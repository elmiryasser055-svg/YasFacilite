// frontend/src/store/uiStore.ts
// YasFacilite — حالة الواجهة العامة (theme, language, sidebar).

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Theme, Language } from "../types";
import { applyDocumentDir } from "../i18n";

// ============================================================
// الشكل
// ============================================================
interface UiState {
  theme: Theme;
  language: Language;
  sidebarOpen: boolean;     // على الشاشات الصغيرة فقط
  sidebarCollapsed: boolean; // على الشاشات الكبيرة

  // أفعال
  setTheme: (t: Theme) => void;
  setLanguage: (l: Language) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleCollapse: () => void;
}

const STORAGE_KEY = "yasfacilite.ui";

// ============================================================
// تطبيق الثيم على <html>
// ============================================================
export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  if (theme === "dark") html.classList.add("dark");
  else html.classList.remove("dark");
}

// ============================================================
// التخزين
// ============================================================
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "light",
      language: "ar",
      sidebarOpen: false,
      sidebarCollapsed: false,

      setTheme: (t) => {
        applyTheme(t);
        set({ theme: t });
      },

      setLanguage: (l) => {
        applyDocumentDir(l);
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("yasfacilite.lang", l);
        }
        set({ language: l });
      },

      toggleSidebar: () =>
        set((s) => ({ sidebarOpen: !s.sidebarOpen })),

      setSidebarOpen: (open) => set({ sidebarOpen: open }),

      toggleCollapse: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // نطبّق الثيم و dir عند الاسترجاع عبر onRehydrateStorage.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        applyTheme(state.theme);
        applyDocumentDir(state.language);
      },
    }
  )
);
