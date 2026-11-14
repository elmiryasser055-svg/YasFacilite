
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { X, Sparkles } from "lucide-react";
import { NAV_ITEMS } from "./navConfig";
import { useUiStore } from "../../store/uiStore";
import { useCurrentUser } from "../../store/authStore";
import { cn } from "../../lib/cn";

export function Sidebar() {
  const { t } = useTranslation();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const session = useCurrentUser();

  // لكل عنصر، تحقّق من الصلاحيات. owner يرى الكل تلقائيًا (عبر hasAnyPermission).
  // هنا نحسبها يدويًا لأن hook لا يُستدعى في map.
  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.enabled) return false;
    if (!item.requiredPermissions || item.requiredPermissions.length === 0)
      return true;
    if (!session) return false;
    if (session.role === "owner") return true;
    return item.requiredPermissions.some((p) =>
      session.permissions.includes(p)
    );
  });

  return (
    <>
      {/* Backdrop على الشاشات الصغيرة */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[rgb(0_41_65_/_0.45)] backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          // ============================================================
          // القاعدة:
          //  - fixed على الجوال، static على الديسكتوب (lg:static).
          //  - start-0 = inset-inline-start: 0 (logical) — صحيحة في Tailwind v3.3+.
          //    ملاحظة: كانت "inline-start-0" وليست class صحيحة → تُهمل كليًا،
          //    فيبقى الـ fixed aside بدون تثبيت أفقي ويخرج عن موضعه على الجوال.
          // ============================================================
          "fixed inset-y-0 start-0 z-40 flex w-72 flex-col gap-1 p-4 transition-transform duration-300 ease-out lg:static lg:translate-x-0",
          "yc-glass border-e border-[var(--glass-border)]",
          // ============================================================
          // تحكّم بالظهور:
          //  - مفتوح  → translate-x-0 (ظاهر على كل المقاسات).
          //  - مغلق   → نُخفيه خارج الشاشة فقط تحت lg عبر max-lg:
          //             • LTR (الافتراضي): -translate-x-full (يسار).
          //             • RTL: rtl:max-lg:translate-x-full (يمين).
          //    لماذا max-lg بدل ltr:/rtl: + lg:؟
          //    لأن selector-variant مثل [dir="ltr"] لها specificity أعلى (0,1,1)
          //    من responsive media-query (0,1,0)، فكانت تتفوّق على lg:translate-x-0
          //    وتبقي الـ sidebar مخفيًا حتى على الديسكتوب. باستعمال max-lg: نضمن
          //    أن قاعدة الإخفاء لا تنطبق إطلاقًا عند lg+، فيكتفي الـ aside بـ
          //    lg:static lg:translate-x-0 ويظهر طبيعيًا.
          //  - يتطلّب Tailwind v3.2+ (لمتغير max-lg) و v3.3+ (للـ start-0).
          //    ولتشغيل rtl: أضف في tailwind.config:
          //      addVariant('rtl', '&[dir="rtl"]')   // أو plugins تدعم direction
          // ============================================================
          sidebarOpen
            ? "translate-x-0"
            : "max-lg:-translate-x-full rtl:max-lg:translate-x-full"
        )}
        aria-label={t("layout.sidebar")}
      >
        {/* Header (شعار التطبيق + زر إغلاق للشاشات الصغيرة) */}
        <div className="mb-4 flex items-center justify-between gap-2 px-2 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] text-white shadow-[var(--shadow-sm)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-[var(--text-primary)]">
                {t("common.appName")}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {t("common.appTagline")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
            aria-label={t("layout.closeSidebar")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nav items */}
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("layout.appNav")}
          </p>
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const label = t(item.labelKey);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn("yc-sidebar-item", isActive && "active")
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="flex-1 truncate">{label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Footer: store info */}
        {session && (
          <div className="mt-auto rounded-xl bg-[var(--bg-hover)] p-3">
            <p className="text-xs text-[var(--text-muted)]">
              {t("layout.store")}
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-[var(--text-primary)]">
              {session.storeName}
            </p>
          </div>
        )}
      </aside>
    </>
  );
}