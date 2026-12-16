// backend/modules/debits/debits.version.ts
// علامة إصدار خدمات debits — مشتركة بين ملفات الوحدة (القائمة/التصدير).
// تُعاد مع نتيجة getMonthly وتُطبع في سجلات التصدير. الواجهة تعرض
// تحذيرًا تلقائيًا إن غابت أو اختلفت القيمة (نسخة قديمة من الملفات).
export const DEBITS_SERVICE_VERSION = "v4-search-stats";
