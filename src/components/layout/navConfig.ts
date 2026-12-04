// frontend/src/components/layout/navConfig.ts
// YasFacilite — تعريف عناصر التنقّل في الـ Sidebar.
// يربط كل route بـ: icon, i18nKey, requiredPermission (لإخفاء العناصر بدون صلاحية).

import {
  LayoutDashboard,
  Users,
  Refrigerator,
  FileText,
  CalendarClock,
  Wallet,
  BarChart3,
  DatabaseBackup,
  Settings,
  KeyRound,
  Printer,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Permission } from "../../lib/permissions";

export interface NavItem {
  path: string;
  labelKey: string;        // i18n key تحت namespace "layout"
  icon: LucideIcon;
  // الصلاحيات المطلوبة: يكفي واحدة منها (OR) — owner يرى الكل.
  requiredPermissions?: Permission[];
  // نسخة الأمر (إخفاء P1 حاليًا)
  enabled?: boolean;
}

// ============================================================
// قائمة العناصر
// ============================================================
export const NAV_ITEMS: NavItem[] = [
  {
    path: "/dashboard",
    labelKey: "layout.dashboard",
    icon: LayoutDashboard,
    requiredPermissions: ["customers.view", "products.view", "contracts.view"],
    enabled: true,
  },
  {
    path: "/customers",
    labelKey: "layout.customers",
    icon: Users,
    requiredPermissions: ["customers.view"],
    enabled: true,
  },
  {
    path: "/products",
    labelKey: "layout.products",
    icon: Refrigerator,
    requiredPermissions: ["products.view"],
    enabled: true,
  },
  {
    path: "/contracts",
    labelKey: "layout.contracts",
    icon: FileText,
    requiredPermissions: ["contracts.view"],
    enabled: true,
  },
  {
    path: "/debits",
    labelKey: "layout.debits",
    icon: CalendarClock,
    requiredPermissions: ["debits.view"],
    enabled: true,
  },
  {
    path: "/print",
    labelKey: "layout.print",
    icon: Printer,
    requiredPermissions: ["print.view"],
    enabled: true,
  },
  {
    path: "/payments",
    labelKey: "layout.payments",
    icon: Wallet,
    requiredPermissions: ["payments.view", "payments.create"],
    enabled: true,
  },
  {
    path: "/reports",
    labelKey: "layout.reports",
    icon: BarChart3,
    requiredPermissions: ["reports.view"],
    enabled: true,
  },
  {
    path: "/backup",
    labelKey: "layout.backup",
    icon: DatabaseBackup,
    requiredPermissions: ["backup.export", "backup.import"],
    enabled: true,
  },
  // {
  //   path: "/license",
  //   labelKey: "layout.license",
  //   icon: KeyRound,
  //   requiredPermissions: ["licensing.manage"],
  //   enabled: true,
  // },
  {
    path: "/settings",
    labelKey: "layout.settings",
    icon: Settings,
    requiredPermissions: ["settings.view"],
    enabled: true,
  },
];
