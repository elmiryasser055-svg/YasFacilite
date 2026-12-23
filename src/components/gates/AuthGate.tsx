// frontend/src/components/gates/AuthGate.tsx
// YasFacilite — بوابة المصادقة.
// تتحقق من وجود جلسة محفوظة. إن لم تكن، تُعيد التوجيه لـ /login.
// تُستعمل حول الـ routes المحمية.
//
// خاصية «تذكرني» — مدى الحياة: عند وجود جلسة محفوظة مع تفعيل «تذكرني»
// يتحقق الـ gate من الجلسة مع الـ backend (auth:resume) قبل عرض الصفحات:
//   - النجاح  : يُحدّث بيانات الجلسة (الصلاحيات واسم المحل قد تكون تغيّرت).
//   - الفشل   : تُسقط الجلسة المحلية فيُعاد التوجيه لـ /login تلقائيًا.
// أثناء التحقق تُعرض شاشة تحميل خفيفة — فلا تُركّب الصفحات المحمية قبل
// تأكيد الجلسة (يتجنب استعلامات تفشل بـ 401 قبل اكتمال الاسترجاع).

import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { ipcClient } from "../../lib/ipcClient";
import { useAuthStore } from "../../store/authStore";
import { PageLoader } from "../ui";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const session = useAuthStore((s) => s.session);
  const rememberMe = useAuthStore((s) => s.rememberMe);
  const setSession = useAuthStore((s) => s.setSession);
  const location = useLocation();

  // الاسترجاع الصامت — يجري مرة واحدة لكل تحميل للـ renderer، فقط
  // عند وجود جلسة محفوظة وتفعيل «تذكرني». نبدأ بحالة "جارٍ" لتجنّب
  // وميض الصفحات المحمية قبل اكتمال التحقق.
  const [resuming, setResuming] = useState(() => session != null && rememberMe);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (!session || !rememberMe || attemptedRef.current) {
      setResuming(false);
      return;
    }
    attemptedRef.current = true;
    ipcClient.auth
      .resume({ token: session.token })
      .then((result) => {
        // تحديث الجلسة بالبيانات الطازجة من الـ backend
        setSession({
          token: result.token,
          userId: result.userId,
          role: result.role,
          permissions: result.permissions,
          storeId: result.storeId,
          storeName: result.storeName,
        });
      })
      .catch(() => {
        // جلسة تالفة أو مُلغاة — إسقاطها يُعيد التوجيه لـ /login
        useAuthStore.getState().clear();
      })
      .finally(() => setResuming(false));
    // مرة واحدة عند التركيب فقط — session عمداً خارج التبعيات
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!session) {
    // احفظ الموقع الأصلي ليُعاد إليه بعد تسجيل الدخول.
    return (
      <Navigate to="/login" replace state={{ from: location.pathname }} />
    );
  }

  // شاشة تحميل أثناء التحقق من الجلسة المُذكَرة (لحظات فقط)
  if (resuming) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <PageLoader />
      </div>
    );
  }

  return <>{children}</>;
}
