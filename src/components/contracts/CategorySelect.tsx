import { useTranslation } from "react-i18next";
import { Layers } from "lucide-react";
import { useIpcQuery } from "../../hooks";
import type { CategoryResult } from "../../types";

// الفئة = اسم + حساب CCP خاص — يسجلها المستخدم في التسجيل الأولي أو
// الإعدادات وتُجلب هنا من قاعدة البيانات. يوم الاقتطاع ليس للفئة —
// يُشتق من تاريخ أول اقتطاع للبند (نفس يوم كل شهر).

// نص CCP جاهز للعرض/الطباعة: "الحساب / المفتاح" أو "الحساب" فقط
export function categoryCcpLabel(
  c: CategoryResult | null | undefined
): string {
  if (!c) return "";
  return c.ccpKey ? `${c.ccpAccount} / ${c.ccpKey}` : c.ccpAccount;
}

export function CategorySelect({
  value,
  onChange,
  disabled = false,
  error,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  error?: string;
}) {
  const { t } = useTranslation();
  // النشطة فقط — البنود الجديدة لا تُربط بفئة موقوفة
  const { data, isLoading } = useIpcQuery(
    "categories:list",
    { activeOnly: true },
    { cacheKey: "categories:list:active" }
  );
  const options = (data ?? []) as CategoryResult[];

  const selectClass =
    "w-full appearance-none rounded-lg border bg-[var(--bg-hover)] py-2 pe-8 ps-9 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--color-primary-500)] disabled:cursor-not-allowed disabled:opacity-60 " +
    (error ? "border-[var(--color-danger-500)]" : "border-[var(--border-light)]");

  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--text-muted)]">
        {t("contracts.category")}
      </span>
      <div className="relative">
        <Layers className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <select
          value={value ?? ""}
          disabled={disabled || isLoading}
          onChange={(e) =>
            onChange(e.target.value === "" ? null : Number(e.target.value))
          }
          className={selectClass}
        >
          <option value="">
            {t("contracts.categoryNone")}
          </option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} — CCP {categoryCcpLabel(c)}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <span className="block text-xs text-[var(--color-danger-600)]">{error}</span>
      ) : (
        <span className="block text-[11px] text-[var(--text-muted)]">
          {t("contracts.categoryHint")}
        </span>
      )}
    </label>
  );
}
