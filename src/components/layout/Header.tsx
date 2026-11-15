// frontend/src/components/layout/Header.tsx
// YasFacilite — ترويسة للشاشات الصغيرة فقط (زر فتح القائمة).
// على الديسكتوب كل شيء (ثيم/لغة/مستخدم/خروج) داخل الـ Sidebar كما في YasStore.

import { useTranslation } from "react-i18next";
import { Menu } from "lucide-react";
import { useUiStore } from "../../store/uiStore";
import Logo from "../../../public/assets/yasfacilite-col.png";

export function Header() {
  const { t } = useTranslation();
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[var(--glass-border)] px-4 yc-glass lg:hidden">
      <button
        type="button"
        onClick={toggleSidebar}
        className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        aria-label={t("layout.openSidebar")}
      >
        <Menu className="h-5 w-5" />
      </button>
      <img src={Logo} alt="YasFacilite" className="h-8 w-auto" />
    </header>
  );
}