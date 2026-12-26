
import { useTranslation } from "react-i18next";
import { AlertTriangle, Layers, Plus, Trash2 } from "lucide-react";

import { Button, Input } from "../ui";

// ============================================================
// أنواع مساعدة
// ============================================================
// مسودة فئة في التسجيل الأولي — تطابق setupCategorySchema في backend
export interface SetupCategoryDraft {
  name: string;
  ccpAccount: string; // 10 أرقام مع الأصفار البادئة
  ccpKey: string;     // 1-2 رقم (اختياري)
}

// تحقق خفيف قبل الإرسال — التحقق النهائي في الـ backend (Zod)
export function isSetupCategoriesValid(
  categories: SetupCategoryDraft[]
): boolean {
  return categories.every(
    (c) =>
      c.name.trim().length >= 1 &&
      /^\d{10}$/.test(c.ccpAccount.trim()) &&
      (c.ccpKey.trim() === "" || /^\d{1,2}$/.test(c.ccpKey.trim()))
  );
}

// ============================================================
// حقل نصي مصغّر (نفس نمط TextField في SettingsPage)
// ============================================================
function Field({
  label,
  value,
  onChange,
  placeholder,
  dir,
  invalid = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  dir?: "ltr" | "rtl";
  invalid?: boolean;
}) {
  return (
    <label className="block space-y-1" dir={dir}>
      <span className="text-xs font-medium text-[var(--text-muted)]">
        {label}
      </span>
      <Input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={
          invalid ? "border-[var(--color-danger-500)]" : undefined
        }
      />
    </label>
  );
}

// ============================================================
// المكوّن
// ============================================================
export function CategoriesSetupStep({
  categories,
  onChange,
}: {
  categories: SetupCategoryDraft[];
  onChange: (next: SetupCategoryDraft[]) => void;
}) {
  const { t } = useTranslation();

  function updateRow(index: number, patch: Partial<SetupCategoryDraft>) {
    onChange(categories.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function removeRow(index: number) {
    onChange(categories.filter((_, i) => i !== index));
  }

  function addRow() {
    onChange([...categories, { name: "", ccpAccount: "", ccpKey: "" }]);
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-[var(--border-light)] p-4">
        {/* الحالة الفارغة — الفئات اختيارية هنا، تُدار لاحقًا من الإعدادات */}
        {categories.length === 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-hover)] p-3 text-xs text-[var(--text-muted)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {t("settings.category.empty")} · {t("contracts.categoryHint")}
            </span>
          </div>
        )}

        {categories.map((c, i) => {
          const ccpBad =
            c.ccpAccount.trim() !== "" &&
            !/^\d{10}$/.test(c.ccpAccount.trim());
          const keyBad =
            c.ccpKey.trim() !== "" && !/^\d{1,2}$/.test(c.ccpKey.trim());
          return (
            <div
              key={i}
              className="grid grid-cols-1 items-end gap-2 rounded-xl border border-[var(--border-light)] p-3 sm:grid-cols-[1fr_1.2fr_80px_auto]"
            >
              <div className="flex items-center gap-2 sm:col-span-4">
                <Layers className="h-4 w-4 shrink-0 text-[var(--color-primary-500)]" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t("contracts.category")} {i + 1}
                </span>
              </div>
              <Field
                label={t("settings.category.name")}
                placeholder={t("settings.category.namePlaceholder")}
                value={c.name}
                onChange={(v) => updateRow(i, { name: v })}
              />
              <Field
                label={t("settings.category.ccpAccount")}
                placeholder={t("settings.category.ccpPlaceholder")}
                dir="ltr"
                value={c.ccpAccount}
                onChange={(v) => updateRow(i, { ccpAccount: v })}
                invalid={ccpBad}
              />
              <Field
                label={t("settings.category.ccpKey")}
                dir="ltr"
                value={c.ccpKey}
                onChange={(v) => updateRow(i, { ccpKey: v })}
                invalid={keyBad}
              />
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => removeRow(i)}
              >
                {t("common.delete")}
              </Button>
            </div>
          );
        })}

        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={addRow}
        >
          {t("settings.category.add")}
        </Button>
    </div>
  );
}
