// frontend/src/i18n/locales/setupUi.ts
// YasFacilite — مفاتيح صفحة الإعداد الأولي (SetupGate + خطوة الفئات).
// تُدمج فوق namespace "auth" وقسم settings.category لكل لغة في
// resources أدناه (نفس نمط contractsUi و printUi) — حتى لا نلمس
// ملفات ar.ts و fr.ts الضخمة عند إضافة مفاتيح صفحة الإعداد.

// ── العربية ──
export const arSetupUi = {
  // قسم auth — أقسام مرقّمة وتلميحات
  auth: {
    setupOwnerSection: "معلومات المالك",
    setupOwnerHint: "حساب المالك الأول للدخول إلى النظام",
    setupStoreSection: "بيانات المحل",
    setupStoreHint: "تظهر في العقود والمستندات المطبوعة",
    setupCategoriesSection: "فئات الاقتطاع",
    setupCategoriesHint:
      "اختياري — وجهة استقطاع خاصة بكل فئة، ويمكن إضافتها لاحقًا من الإعدادات",
    setupCategoriesEmpty:
      "لا توجد فئات بعد — الإضافة اختيارية، ويمكنك إضافتها لاحقًا من الإعدادات",
    setupCategoriesCount: "الفئات: {{count}}",
    usernameHint: "حروف إنجليزية وأرقام و _ فقط",
    passwordHint: "6 أحرف على الأقل",
    ccpHint: "10 أرقام متتالية",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    setupSubmit: "إنشاء الحساب والبدء",
    setupSuccessHint: "جارٍ تحويلك إلى تسجيل الدخول…",
  },
  // قسم settings.category — رسالة خطأ مفتاح الحساب
  settingsCategory: {
    ccpKeyInvalid: "المفتاح: رقم أو رقمان فقط",
  },
};

// ── الفرنسية ──
export const frSetupUi = {
  auth: {
    setupOwnerSection: "Informations du propriétaire",
    setupOwnerHint: "Compte du premier propriétaire pour accéder au système",
    setupStoreSection: "Informations de la boutique",
    setupStoreHint: "Apparaissent dans les contrats et les documents imprimés",
    setupCategoriesSection: "Catégories de retenue",
    setupCategoriesHint:
      "Facultatif — une destination de retenue dédiée par catégorie, à ajouter plus tard dans les paramètres",
    setupCategoriesEmpty:
      "Aucune catégorie — l'ajout est facultatif, vous pouvez les ajouter plus tard dans les paramètres",
    setupCategoriesCount: "Catégories : {{count}}",
    usernameHint: "Lettres latines, chiffres et _ uniquement",
    passwordHint: "Au moins 6 caractères",
    ccpHint: "10 chiffres consécutifs",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    setupSubmit: "Créer le compte et commencer",
    setupSuccessHint: "Redirection vers la connexion…",
  },
  settingsCategory: {
    ccpKeyInvalid: "La clé : 1 ou 2 chiffres uniquement",
  },
};
