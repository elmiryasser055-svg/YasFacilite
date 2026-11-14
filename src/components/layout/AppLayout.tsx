// frontend/src/components/layout/AppLayout.tsx
// YasFacilite — الهيكل العام: Sidebar + Header + Outlet (محتوى الصفحة).
// يستعمله AuthGate كـ shell داخلي بعد التحقق من الجلسة.

import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";

export function AppLayout() {
  return (
    <div className="flex min-h-screen w-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-x-hidden p-4 md:p-6">
          {/* animate-fade-in-up على الصفحة لإحساس بالحركة */}
          <div className="mx-auto max-w-7xl animate-fade-in-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
