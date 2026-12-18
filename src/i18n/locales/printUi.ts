// frontend/src/i18n/locales/printUi.ts
// YasFacilite — مفاتيح قسم الطباعة للهيكل الجديد (عربية + فرنسية).
//
// بدل تعديل ملفي الحزم الكاملين (ar.ts / fr.ts)، تُدمج هذه الإضافة
// فوق namespace "print" داخل i18n/index.ts (نفس نمط contractsUi):
//   print: { ...ar.print, ...arPrintUi }
//
// المفاتيح الجديدة — صفحة الطباعة بعد التقسيم إلى مكوّنات:
//   • الهيكل: خطوات (زبون ← عقد ← طباعة) + تلميحات الصفحة.
//   • CustomerPicker: بحث + شارات فلترة بالفئات المحفوظة في قاعدة
//     البيانات + بطاقات زبائن بدل جدول.
//   • ContractItemPicker: شريط عقود + بطاقات بنود مع فئة كل بند.
//   • PrelevementPreview: معاينة النموذج وزر الطباعة.

export const arPrintUi = {
  // ── الهيكل — الخطوات والتلميحات ──
  pageHint: "اختر الزبون ← العقد ← البند ثم اطبع النموذج الرسمي",
  stepTwoHint: "اختر العقد من الشريط ثم البند — تظهر المعاينة وزر الطباعة فورًا",
  stepCustomer: "الزبون",
  stepContract: "العقد",
  stepPrint: "الطباعة",
  changeCustomer: "تغيير الزبون",
  // ── الخطوة 1: البحث والفلترة بالفئات ──
  searchPlaceholder: "ابحث بالاسم أو حساب CCP أو الهاتف…",
  filterByCategory: "الفئة",
  allCategories: "كل الفئات",
  noCustomers: "لا يوجد زبائن",
  noCustomersInCategory: "لا يوجد زبائن لديهم بنود في هذه الفئة",
  searchHint: "ابدأ الكتابة للبحث بالاسم أو حساب CCP أو الهاتف",
  // ── الخطوة 2: شريط العقود وبطاقات البنود ──
  contractsOf: "عقود الزبون",
  noContractsForCustomer: "لا توجد عقود لهذا الزبون",
  itemsOfContract: "بنود العقد المختار",
  itemsCount: "{{count}} بند",
  selectContractFirst: "اختر عقدًا من الشريط أعلاه لعرض بنوده",
  storeAccount: "حساب المحل",
  previewHint: "تظهر معاينة النموذج هنا فور اختيار البند",
};

export const frPrintUi = {
  // ── Structure — étapes et indications ──
  pageHint:
    "Choisissez le client, puis le contrat, puis la ligne, puis imprimez le modèle officiel",
  stepTwoHint:
    "Choisissez le contrat dans la barre puis la ligne — l'aperçu et le bouton d'impression apparaissent immédiatement",
  stepCustomer: "Client",
  stepContract: "Contrat",
  stepPrint: "Impression",
  changeCustomer: "Changer de client",
  // ── Étape 1 : recherche et filtrage par catégories ──
  searchPlaceholder: "Rechercher par nom, compte CCP ou téléphone…",
  filterByCategory: "Catégorie",
  allCategories: "Toutes les catégories",
  noCustomers: "Aucun client",
  noCustomersInCategory: "Aucun client avec des lignes dans cette catégorie",
  searchHint:
    "Commencez à taper pour rechercher par nom, compte CCP ou téléphone",
  // ── Étape 2 : barre des contrats et cartes des lignes ──
  contractsOf: "Contrats du client",
  noContractsForCustomer: "Aucun contrat pour ce client",
  itemsOfContract: "Lignes du contrat sélectionné",
  itemsCount: "{{count}} ligne(s)",
  selectContractFirst:
    "Choisissez un contrat dans la barre ci-dessus pour afficher ses lignes",
  storeAccount: "Compte du magasin",
  previewHint:
    "L'aperçu du modèle s'affiche ici dès qu'une ligne est sélectionnée",
};
