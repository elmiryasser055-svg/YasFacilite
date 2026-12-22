
import { useTranslation } from "react-i18next";
import { Layers, Plus, Trash2 } from "lucide-react";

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

// تنظيف الإدخال الرقمي: أرقام فقط + طول أقصى — يمنع الأحرف غير الصالحة
function digitsOnly(v: string, max: number): string {
  return v.replace(/\D/g, "").slice(0, max);
}

// هل الصف «مبدوء»؟ (أي حقل فيه شيء) — الصفوف الفارغة كليًا تُتجاهل عند
// الإرسال، فلا نعرض أخطاء على صف لم يبدأه المستخدم أصلًا.
function rowTouched(c: SetupCategoryDraft): boolean {
  return (
    c.name.trim() !== "" || c.ccpAccount.trim() !== "" || c.ccpKey.trim() !== ""
  );
}

// ============================================================
// حقل نصي مصغّر — تسمية + عدّاد اختياري + رسالة خطأ سطرية
// ============================================================
function Field({
  label,
  value,
  onChange,
  placeholder,
  dir,
  invalid = false,
  maxLength,
  inputMode,
  counter,
  errorMessage,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  dir?: "ltr" | "rtl";
  invalid?: boolean;
  maxLength?: number;
  inputMode?: "numeric" | "text";
  // عدّاد الأرقام المُدخلة (n/10) لحساب CCP
  counter?: { current: number; total: number };
  // رسالة خطأ سطرية تظهر تحت الحقل مباشرة
  errorMessage?: string;
}) {
  const counterDone = counter ? counter.current >= counter.total : false;
  return (
    <label className="block space-y-1" dir={dir}>
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-muted)]">
        <span>{label}</span>
        {counter && (
          <span
            dir="ltr"
            className={
              "font-mono text-[10px] tabular-nums transition-colors " +
              (counterDone
                ? "text-[var(--color-success-500)]"
                : "text-[var(--text-muted)]")
            }
          >
            {counter.current}/{counter.total}
          </span>
        )}
      </span>
      <Input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        hasError={invalid}
        maxLength={maxLength}
        inputMode={inputMode}
        className="!py-2 text-sm"
      />
      {errorMessage && (
        <span className="block animate-fade-in text-[11px] font-medium text-[var(--color-danger-500)]">
          {errorMessage}
        </span>
      )}
    </label>
  );
}

// ============================================================
// المكوّن — بطاقة لكل فئة: رقم + حقول + حذف، بأخطاء سطرية فورية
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
    <div className="space-y-3">
      {/* الحالة الفارغة — الفئات اختيارية هنا، تُدار لاحقًا من الإعدادات */}
      {categories.length === 0 && (
        <div className="animate-fade-in-scale flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--border-light)] bg-[var(--bg-hover)] px-4 py-6 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-primary-500)]/10 text-[var(--color-primary-500)]">
            <Layers className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            {t("auth.setupCategoriesEmpty")}
          </p>
          <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
            {t("contracts.categoryHint")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={addRow}
            className="mt-1"
          >
            {t("settings.category.add")}
          </Button>
        </div>
      )}

      {/* بطاقة لكل فئة — الأنيميشن CSS يعمل عند إضافة صف جديد فقط */}
      {categories.map((c, i) => {
        const ccpBad =
          c.ccpAccount.trim() !== "" && !/^\d{10}$/.test(c.ccpAccount.trim());
        const keyBad =
          c.ccpKey.trim() !== "" && !/^\d{1,2}$/.test(c.ccpKey.trim());
        // أخطاء سطرية فقط على صف «مبدوء» — لا نزعج المستخدم على صف فارغ
        const touched = rowTouched(c);
        const nameError = touched && c.name.trim() === "";
        const ccpError = touched && !/^\d{10}$/.test(c.ccpAccount.trim());
        return (
          <div
            key={i}
            className="animate-fade-in-up rounded-xl border border-[var(--border-light)] bg-[var(--bg-card)] p-3 transition-colors hover:border-[var(--border-medium)] sm:p-4"
          >
            {/* رأس البطاقة: رقم الفئة + زر الحذف */}
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] font-mono text-[11px] font-bold text-white shadow-[var(--shadow-sm)]">
                  {i + 1}
                </span>
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t("contracts.category")} {i + 1}
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeRow(i)}
                title={t("common.delete")}
                aria-label={`${t("common.delete")} ${i + 1}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-all hover:scale-110 hover:bg-[var(--color-danger-500)]/10 hover:text-[var(--color-danger-500)] active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* الحقول: الاسم | حساب CCP | المفتاح */}
            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[1.1fr_1.4fr_0.7fr]">
              <Field
                label={t("settings.category.name")}
                placeholder={t("settings.category.namePlaceholder")}
                value={c.name}
                onChange={(v) => updateRow(i, { name: v })}
                invalid={nameError}
                errorMessage={
                  nameError ? t("settings.category.nameRequired") : undefined
                }
              />
              <Field
                label={t("settings.category.ccpAccount")}
                placeholder={t("settings.category.ccpPlaceholder")}
                dir="ltr"
                value={c.ccpAccount}
                onChange={(v) =>
                  updateRow(i, { ccpAccount: digitsOnly(v, 10) })
                }
                invalid={ccpError}
                maxLength={10}
                inputMode="numeric"
                counter={{ current: c.ccpAccount.length, total: 10 }}
                errorMessage={
                  ccpError ? t("settings.category.ccpRequired") : undefined
                }
              />
              <Field
                label={t("settings.category.ccpKey")}
                dir="ltr"
                value={c.ccpKey}
                onChange={(v) => updateRow(i, { ccpKey: digitsOnly(v, 2) })}
                invalid={keyBad}
                maxLength={2}
                inputMode="numeric"
                errorMessage={
                  keyBad ? t("settings.category.ccpKeyInvalid") : undefined
                }
              />
            </div>
          </div>
        );
      })}

      {/* زر الإضافة — كامل العرض بأسلوب متقطع عند وجود صفوف */}
      {categories.length > 0 && (
        <button
          type="button"
          onClick={addRow}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-light)] py-2.5 text-sm font-medium text-[var(--text-muted)] transition-all hover:border-[var(--color-primary-500)] hover:bg-[var(--color-primary-500)]/5 hover:text-[var(--color-primary-500)] active:scale-[0.99]"
        >
          <Plus className="h-4 w-4" />
          {t("settings.category.add")}
        </button>
      )}
    </div>
  );
}
