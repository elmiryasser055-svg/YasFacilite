// frontend/src/hooks/useTheme.ts
// YasFacilite — hook للتحكم بالثيم (مظلم/فاتح) عبر uiStore + نظام IPC.

import { useCallback } from "react";
import { useUiStore } from "../store/uiStore";
import { ipcClient } from "../lib/ipcClient";
import type { Theme } from "../types";

// useTheme — يرجع الثيم الحالي + دالة toggle/change.
// يقوم بمزامنة الـ state محليًا وفي الـ backend (system:setTheme).
export function useTheme() {
  const theme = useUiStore((s) => s.theme);
  const setThemeStore = useUiStore((s) => s.setTheme);

  const change = useCallback(
    async (t: Theme) => {
      setThemeStore(t); // تطبيق فوري محليًا
      try {
        await ipcClient.system.setTheme({ theme: t });
      } catch {
        // فشل المزامنة مع الـ backend غير حرج — الإعداد المحلي كافٍ.
      }
    },
    [setThemeStore]
  );

  const toggle = useCallback(() => {
    void change(theme === "dark" ? "light" : "dark");
  }, [theme, change]);

  return { theme, change, toggle, isDark: theme === "dark" };
}
