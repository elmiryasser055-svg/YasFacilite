// frontend/src/components/gates/AuthGate.tsx
// YasFacilite — بوابة المصادقة.
// تتحقق من وجود جلسة محفوظة. إن لم تكن، تُعيد التوجيه لـ /login.
// تُستعمل حول الـ routes المحمية.

import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const session = useAuthStore((s) => s.session);
  const location = useLocation();

  if (!session) {
    // احفظ الموقع الأصلي ليُعاد إليه بعد تسجيل الدخول.
    return (
      <Navigate to="/login" replace state={{ from: location.pathname }} />
    );
  }
  return <>{children}</>;
}
