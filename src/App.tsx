// frontend/src/App.tsx
// YasFacilite — جذر التطبيق: Router + Gates + Pages.
//
// تسلسل الـ gates:
//   1. SetupGate:    هل النظام مُهيّأ (يوجد مالك)؟ إن لا → شاشة الإعداد.
//   2. LicenseGate:  هل الترخيص مفعّل؟ إن لا → شاشة التفعيل.
//   3. AuthGate:     هل يوجد جلسة محفوظة؟ إن لا → /login.
//   4. AppLayout:    الـ shell (Sidebar + Header + Outlet).
//
// 🔧 تحميل الصفحات كسولًا (React.lazy) — يعادل loading.tsx في Next.js:
// كل صفحة chunk مستقل يُحمّل عند أول تنقّل إليها، وأثناء التحميل تُعرض
// شاشة PageLoader عصرية. الفائدة: حزمة أولى أصغر وبداية أسرع.
// ⚡ مع تسخين مسبق (usePreloadPages أدناه) تُحمّل كل chunks الصفحات
// أثناء فراغ المحرك بعد الإقلاع — فالتنقل يصبح فوريًا ولا تظهر شاشة
// التحميل عمليًا، مع الاحتفاظ بفائدة التقسيم.

import { Suspense, lazy, useEffect } from "react";
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { useUiStore } from "./store/uiStore";
import { applyTheme } from "./store/uiStore";
import { changeLanguage, applyDocumentDir } from "./i18n";

import { SetupGate } from "./components/gates/SetupGate";
import { LicenseGate } from "./components/gates/LicenseGate";
import { AuthGate } from "./components/gates/AuthGate";
import { AppLayout } from "./components/layout/AppLayout";
import { PageLoader, ToastContainer } from "./components/ui";

// ============================================================
// الصفحات — تُحمّل كسولًا (كل صفحة chunk مستقل)
// الافتراضي في الصفحة = lazy مباشر؛ الاسمي = عبر then(m => …)
// ============================================================
const LoginPage = lazy(() => import("./pages/LoginPage"));
const CustomersPage = lazy(() =>
  import("./pages/CustomersPage").then((m) => ({ default: m.CustomersPage }))
);
const ProductsPage = lazy(() =>
  import("./pages/ProductsPage").then((m) => ({ default: m.ProductsPage }))
);
const ContractsPage = lazy(() =>
  import("./pages/ContractsPage").then((m) => ({ default: m.ContractsPage }))
);
const DebitsPage = lazy(() =>
  import("./pages/DebitsPage").then((m) => ({ default: m.DebitsPage }))
);
const PrintPage = lazy(() =>
  import("./pages/PrintPage").then((m) => ({ default: m.PrintPage }))
);
const PaymentsPage = lazy(() =>
  import("./pages/PaymentsPage").then((m) => ({ default: m.PaymentsPage }))
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const LicensePage = lazy(() =>
  import("./pages/LicensePage").then((m) => ({ default: m.LicensePage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

// ============================================================
// تطبيق الـ theme + dir عند الإقلاع
// ============================================================
function useBootstrapUi() {
  const theme = useUiStore((s) => s.theme);
  const language = useUiStore((s) => s.language);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    applyDocumentDir(language);
    void changeLanguage(language);
  }, [language]);
}

// ============================================================
// ⚡ تسخين مسبق لـ chunks الصفحات أثناء فراغ المحرك
// ============================================================
// أول تنقل لكل صفحة كان ينتظر تحميل chunk الخاص بها (شاشة تحميل).
// في تطبيق Electron كل الملفات محلية — نحمّل كل الصفحات مسبقًا أول
// ما يفرغ المحرك بعد الإقلاع، فيصبح التنقل فوريًا تمامًا.
// ملاحظة: نفس مسارات import الموجودة في lazy أعلاه → نفس الـ chunks
// فيتشاركان الذاكرة ولا تكرار.
function usePreloadPages() {
  useEffect(() => {
    const warm = () => {
      void import("./pages/CustomersPage");
      void import("./pages/ProductsPage");
      void import("./pages/ContractsPage");
      void import("./pages/DebitsPage");
      void import("./pages/PrintPage");
      void import("./pages/PaymentsPage");
      void import("./pages/ReportsPage");
      void import("./pages/LicensePage");
      void import("./pages/SettingsPage");
    };
    const requestIdle = (
      window as unknown as {
        requestIdleCallback?: (cb: () => void) => number;
      }
    ).requestIdleCallback;
    if (requestIdle) {
      requestIdle(() => warm());
    } else {
      const timer = window.setTimeout(warm, 1200);
      return () => window.clearTimeout(timer);
    }
  }, []);
}

// ============================================================
// الـ Router الداخلي
// ============================================================
// نقسم المسارات إلى:
//   - /login            : عام (لا gate) — باستثناء setup/license.
//   - باقي المسارات      : محمية بـ AuthGate داخل AppLayout.
function AppRoutes() {
  return (
    <Routes>
      {/* تسجيل الدخول — خارج AuthGate */}
      <Route path="/login" element={<LoginPage />} />

      {/* المسارات المحمية — داخل Setup → License → Auth gates + AppLayout */}
      <Route
        element={
          <SetupGate>
            <LicenseGate>
              <AuthGate>
                <AppLayout />
              </AuthGate>
            </LicenseGate>
          </SetupGate>
        }
      >
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/contracts" element={<ContractsPage />} />
        <Route path="/debits" element={<DebitsPage />} />
        <Route path="/print" element={<PrintPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/license" element={<LicensePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* الافتراضي — التقارير هي الصفحة الأولى للزبون.
          مسارا /dashboard و /backup أُزيلتا: لوحة المؤشرات استُغنيت
          عنها لصالح التقارير، والنسخ الاحتياطي يعيش كتبويب في الإعدادات —
          إعادة التوجيه تحفظ الروابط القديمة وعادة المستخدم. */}
      <Route path="/" element={<Navigate to="/reports" replace />} />
      <Route path="/dashboard" element={<Navigate to="/reports" replace />} />
      <Route path="/backup" element={<Navigate to="/settings" replace />} />
      <Route path="*" element={<Navigate to="/reports" replace />} />
    </Routes>
  );
}

// ============================================================
// الـ App
// ============================================================
export default function App() {
  useBootstrapUi();
  usePreloadPages();

  return (
    // fallback الإقلاع — يظهر فقط عند تحميل chunk أول صفحة (login أو
    // reports)؛ بعدها تُدار التحميلات داخل AppLayout بـ PageLoader.
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <PageLoader />
        </div>
      }
    >
      {/* 🔧 HashRouter بدل BrowserRouter — إصلاح الشاشة البيضاء بعد
          التثبيت مع الخطأ "Not allowed to load local resource:
          file:///C:/dashboard":
          في الحزمة المثبتة تُحمّل الصفحة عبر file://، وBrowserRouter
          يحاول history.pushState إلى /dashboard — Chromium يرفض ذلك
          على file:// (origin شفاف) فيسقط react-router إلى تنقّل حقيقي،
          والمسار المطلق /dashboard يُحلّ إلى file:///C:/dashboard
          (جذر القرص) → تُمنع العملية وتموت الصفحة قبل عرض أي شيء.
          مع HashRouter تعيش المسارات داخل الـ hash
          (index.html#/dashboard) فلا يُلمس مسار الملف إطلاقًا،
          وبنفس السلوك في dev عبر http://localhost:5173/#/dashboard. */}
      <HashRouter>
        <AppRoutes />
        <ToastContainer />
      </HashRouter>
    </Suspense>
  );
}
