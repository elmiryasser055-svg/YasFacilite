// frontend/src/i18n/locales/contractsUi.ts
// YasFacilite — مفاتيح قسم العقود للهيكل الجديد (عربية + فرنسية).
//
// بدل تعديل ملفي الحزم الكاملين (ar.ts / fr.ts)، تُدمج هذه الإضافة
// فوق namespace "contracts" داخل i18n/index.ts:
//   contracts: { ...ar.contracts, ...arContractsUi }
//
// المفاتيح الجديدة (تستعملها صفحة العقود بعد إعادة هيكلة عرض
// العقود والدفعات عند تحديد زبون):
//   itemsShort          → التسمية القصيرة للبنود في الملخص
//   collectionProgress  → شريط نسبة التحصيل
//   itemInstallments    → عنوان أقساط البند داخل بطاقة البند
//   noItems             → حالة فارغة: عقد بلا بنود
//   countLabel          → شارة عدد العقود في بطاقة الزبون
//   statusStopped       → حالة العقد «الاقتطاع متوقف» (بعد توقيف الاقتطاع)

export const arContractsUi = {
  // حالة العقد «الاقتطاع متوقف» — بعد توقيف الاقتطاع من صفحة الطباعة
  statusStopped: "الاقتطاع متوقف",
  itemsShort: "البنود",
  collectionProgress: "نسبة التحصيل",
  itemInstallments: "أقساط البند",
  noItems: "لا توجد بنود في هذا العقد — استخدم زر «عقد جديد» لإضافة بند",
  countLabel: "{{count}} عقود",
};

export const frContractsUi = {
  statusStopped: "Prélèvement arrêté",
  itemsShort: "Lignes",
  collectionProgress: "Taux de recouvrement",
  itemInstallments: "Échéances de la ligne",
  noItems: "Aucune ligne dans ce contrat — utilisez le bouton « Nouveau contrat » pour en ajouter",
  countLabel: "{{count}} contrats",
};
