// frontend/src/store/authStore.ts
// YasFacilite — حالة المصادقة (Zustand + persist).
// يحمل: حالة الجلسة الحالية، المستخدم، المحل، الصلاحيات.

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Role } from "../types";

// ============================================================
// شكل الجلسة المحفوظة محليًا
// ============================================================
// نحفظ ما يعيده auth:login فقط. الـ token لا يُرسل للـ backend
// (IPC session في الـ backend تعتمد على createSession، لا على token).
// لكن نحتفظ به كـ correlation id لعرض الـ session info.

export interface AuthSession {
  token: string;
  userId: number;
  role: Role;
  permissions: string[];   // من backend (JSON) — يُفحَص لاحقًا عبر helpers في lib/permissions
  storeId: number;
  storeName: string;
}

interface AuthState {
  // البيانات
  session: AuthSession | null;
  initializedAt: string | null;       // وقت آخر تسجيل دخول
  isInitialized: boolean | null;      // هل النظام مُهيّأ (setupInitial)؟ null = غير معروف

  // أفعال
  setSession: (s: AuthSession) => void;
  setInitialized: (v: boolean) => void;
  updatePermissions: (perms: string[]) => void;
  clear: () => void;
}

// ============================================================
// التخزين الدائم — نستخدم localStorage تحت مفتاح خاص.
// ============================================================
const STORAGE_KEY = "yasfacilite.auth";

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      initializedAt: null,
      isInitialized: null,

      setSession: (s) =>
        set({
          session: s,
          initializedAt: new Date().toISOString(),
        }),

      setInitialized: (v) => set({ isInitialized: v }),

      updatePermissions: (perms) =>
        set((state) =>
          state.session
            ? { session: { ...state.session, permissions: perms } }
            : state
        ),

      clear: () =>
        set({
          session: null,
          initializedAt: null,
        }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // لا نحفظ isInitialized — يُجلب من الـ backend عند كل إقلاع.
      partialize: (s) => ({
        session: s.session,
        initializedAt: s.initializedAt,
      }),
    }
  )
);

// ============================================================
// Selectors مريحة
// ============================================================
export const useIsAuthenticated = () =>
  useAuthStore((s) => s.session !== null);

export const useCurrentUser = () => useAuthStore((s) => s.session);

export const useHasPermission = (perm: string) =>
  useAuthStore((s) => {
    if (!s.session) return false;
    if (s.session.role === "owner") return true;
    return s.session.permissions.includes(perm);
  });
