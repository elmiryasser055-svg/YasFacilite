// frontend/src/i18n/index.ts
// YasFacilite — إعداد i18next (AR/FR + RTL/LTR + namespaces).
// يُحمّل قبل أول render من main.tsx (await i18n.init(...)).

import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { ar } from "./locales/ar";
import { fr } from "./locales/fr";
// إضافة قسم العقود للهيكل الجديد (عربية + فرنسية) — تُدمج فوق
// namespace "contracts" لكل لغة في resources أدناه.
import { arContractsUi, frContractsUi } from "./locales/contractsUi";
// إضافة قسم الطباعة للهيكل الجديد (عربية + فرنسية) — تُدمج فوق
// namespace "print" لكل لغة في resources أدناه.
import { arPrintUi, frPrintUi } from "./locales/printUi";
// مفاتيح صفحة الإعداد الأولي (SetupGate + خطوة الفئات) — تُدمج فوق
// namespace "auth" وقسم settings.category لكل لغة في resources أدناه.
import { arSetupUi, frSetupUi } from "./locales/setupUi";

import type { Language } from "../types";

// ============================================================
// Resources
// ============================================================
// كل لغة تشمل namespaces مدمجة (لا fetch). الأسماء:
//   common, auth, layout, validation, customers, products,
//   contracts, debits, payments, reports, settings, backup,
//   license, sync, system, print, errors.

export const SUPPORTED_LANGUAGES: Language[] = ["ar", "fr"];
export const DEFAULT_LANGUAGE: Language = "ar";
export const FALLBACK_LANGUAGE: Language = "ar";

export const NAMESPACES = [
  "common",
  "auth",
  "layout",
  "validation",
  "customers",
  "products",
  "contracts",
  "debits",
  "payments",
  "reports",
  "settings",
  "backup",
  "sync",
  "license",
  "system",
  "print",
  "errors",
] as const;

export type Namespace = (typeof NAMESPACES)[number];

// ============================================================
// تهيئة i18next
// ============================================================
void i18n.use(initReactI18next).init({
  resources: {
    // حزمة كل لغة + مفاتيح قسم العقود الجديدة (contractsUi) + مفاتيح
    // قسم الطباعة الجديدة (printUi) + مفاتيح صفحة الإعداد الأولي
    // (setupUi فوق auth و settings.category) + حالة القسط «متوقفة»
    // (stopped) فوق namespaces contracts و debits و reports و print.
    ar: {
      ...flatten({
        ...ar,
        auth: { ...ar.auth, ...arSetupUi.auth },
        settings: {
          ...ar.settings,
          category: { ...ar.settings.category, ...arSetupUi.settingsCategory },
        },
        contracts: { ...ar.contracts, ...arContractsUi },
        debits: { ...ar.debits, status: { ...ar.debits.status, stopped: "متوقفة" } },
        reports: { ...ar.reports, status: { ...ar.reports.status, stopped: "متوقفة" } },
        print: { ...ar.print, ...arPrintUi },
      }),
    },
    fr: {
      ...flatten({
        ...fr,
        auth: { ...fr.auth, ...frSetupUi.auth },
        settings: {
          ...fr.settings,
          category: { ...fr.settings.category, ...frSetupUi.settingsCategory },
        },
        contracts: { ...fr.contracts, ...frContractsUi },
        debits: { ...fr.debits, status: { ...fr.debits.status, stopped: "Arrêtée" } },
        reports: { ...fr.reports, status: { ...fr.reports.status, stopped: "Arrêté" } },
        print: { ...fr.print, ...frPrintUi },
      }),
    },
  },
  // اللغة الابتدائية من التخزين المحلي (yasfacilite.lang) — كانت ثابتة
  // "ar" فكان اختيار اللغة لا يُستعاد بعد إعادة تشغيل التطبيق.
  // getInitialLanguage معرّفة لاحقًا في هذا الملف (function declaration
  // → hoisted فيتاح استدعاؤها هنا).
  lng: getInitialLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  defaultNS: "common",
  ns: [...NAMESPACES],
  // استعمال '.' كفاصل namespace: "auth.setupTitle" → ns=auth, key=setupTitle
  // بدل الفاصل الافتراضي ':' الذي يجبر الكتابة "auth:setupTitle".
  nsSeparator: ".",
  // keySeparator يبقى '.' (افتراضي) للمفاتيح المتداخلة مثل debits.status.pending
  // → ns=debits, key="status.pending" → status → pending.
  keySeparator: ".",
  interpolation: {
    // React يتكفّل بالهروب.
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
  returnNull: false,
});

// ============================================================
// Helpers
// ============================================================

// flatten: يحوّل { common: {...}, auth: {...} } إلى الصيغة التي يقبلها
// i18next resources (مفاتيح مستوية).
function flatten(
  bundles: Record<string, Record<string, unknown>>
): Record<string, Record<string, unknown>> {
  return bundles;
}

// ============================================================
// تبديل اللغة + تحديث dir
// ============================================================
export async function changeLanguage(lang: Language): Promise<void> {
  await i18n.changeLanguage(lang);
  applyDocumentDir(lang);
}

// applyDocumentDir — يضبط dir و lang على <html>.
// ar → rtl, fr → ltr.
export function applyDocumentDir(lang: Language): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === "ar" ? "rtl" : "ltr";
}

// getInitialLanguage — يستخدم التفضيل المحفوظ أو الافتراضي.
export function getInitialLanguage(): Language {
  if (typeof localStorage === "undefined") return DEFAULT_LANGUAGE;
  const stored = localStorage.getItem("yasfacilite.lang");
  if (stored === "ar" || stored === "fr") return stored;
  return DEFAULT_LANGUAGE;
}

export default i18n;
