// frontend/src/App.tsx
// YasFacilite — جذر التطبيق: Router + Gates + Pages.
//
// تسلسل الـ gates:
//   1. SetupGate:    هل النظام مُهيّأ (يوجد مالك)؟ إن لا → شاشة الإعداد.
//   2. LicenseGate:  هل الترخيص مفعّل؟ إن لا → شاشة التفعيل.
//   3. AuthGate:     هل يوجد جلسة محفوظة؟ إن لا → /login.
//   4. AppLayout:    الـ shell (Sidebar + Header + Outlet).

import { Suspense, useEffect } from "react";
import {
  BrowserRouter,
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
import { ToastContainer } from "./components/ui";

import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import { CustomersPage } from "./pages/CustomersPage";
import { ProductsPage } from "./pages/ProductsPage";
import { ContractsPage } from "./pages/ContractsPage";
import { DebitsPage } from "./pages/DebitsPage";
import { PrintPage } from "./pages/PrintPage";
import { PaymentsPage } from "./pages/PaymentsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { BackupPage } from "./pages/BackupPage";
import { LicensePage } from "./pages/LicensePage";
import { SettingsPage } from "./pages/SettingsPage";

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
// الـ Router الداخلي
// ============================================================
// نقسم المسارات إلى:
//   - /login            : عام (لا gate) — باستثناء setup/license.
//   - باقي المسارات      : محميّة بـ AuthGate داخل AppLayout.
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
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/contracts" element={<ContractsPage />} />
        <Route path="/debits" element={<DebitsPage />} />
        <Route path="/print" element={<PrintPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="/license" element={<LicensePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* الافتراضي */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

// ============================================================
// الـ App
// ============================================================
export default function App() {
  useBootstrapUi();

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-[var(--text-muted)]">
          <div className="animate-pulse-soft">YasFacilite…</div>
        </div>
      }
    >
      <BrowserRouter>
        <AppRoutes />
        <ToastContainer />
      </BrowserRouter>
    </Suspense>
  );
}
