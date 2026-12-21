// frontend/src/i18n/locales/printUi.ts
// YasFacilite — مفاتيح قسم الطباعة للهيكل الجديد (عربية + فرنسية).
//
// بدل تعديل ملفي الحزم الكاملين (ar.ts / fr.ts)، تُدمج هذه الإضافة
// فوق namespace "print" داخل i18n/index.ts (نفس نمط contractsUi):
//   print: { ...ar.print, ...arPrintUi }
//
// المفاتيح — صفحة الطباعة بعد التقسيم إلى مكوّنات:
//   • الهيكل: خطوات (زبون ← عقد ← طباعة) + تلميحات الصفحة.
//   • CustomerPicker: بحث + شارات فلترة بالفئات المحفوظة في قاعدة
//     البيانات + بطاقات زبائن بدل جدول.
//   • ContractItemPicker: شريط عقود + بطاقات بنود مع فئة كل بند.
//   • PrelevementPreview: معاينة النموذج وزر الطباعة.
//   • وضع «توقيف الاقتطاع» (StopPrelevement*): تبويبا الصفحة +
//     اختيار متعدد للزبائن + بيانات رسالة التوقيف + جدول المبالغ + الطباعة.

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
  // ── تبويبا الصفحة: نموذج الاقتطاع / رسالة توقيف الاقتطاع ──
  modeForm: "نموذج الاقتطاع",
  modeStop: "توقيف الاقتطاع",
  stopPageHint:
    "ابحث عن الزبائن بالاسم أو حساب CCP، اخترهم، ثم املأ بيانات رسالة توقيف الاقتطاع واطبعها",
  stopComposeHint: "تحقّق من بيانات الرسالة ومبالغ الاقتطاع ثم اطبع الطلب",
  // ── توقيف الاقتطاع — الخطوة 1: اختيار الزبائن ──
  stopStep1Hint: "اضغط على بطاقة الزبون لإضافته أو إزالته من قائمة التوقيف",
  stopSelected: "المختارون",
  stopSelectedCount: "المختارون: {{count}}",
  stopClearAll: "إلغاء الكل",
  stopRemove: "إزالة",
  stopContinue: "متابعة إلى الرسالة",
  // ── توقيف الاقتطاع — الخطوة 2: الرسالة والطباعة ──
  stopBack: "العودة إلى اختيار الزبائن",
  stopLetterInfo: "بيانات المُرسِل",
  stopSender: "الاسم واللقب",
  stopSenderHint: "صاحب المحل — يُعبّأ تلقائيًا من بيانات المتجر",
  stopActivity: "النشاط",
  stopActivityHint: "اختياري — مثل: تجارة عتاد الإعلام الآلي",
  stopAccount: "الحساب البريدي الجاري",
  stopPhone: "رقم الهاتف",
  stopCity: "المدينة",
  stopDate: "التاريخ",
  stopRowsTitle: "الزبائن المدرجون في الجدول",
  stopMontant: "المبلغ الشهري",
  stopMontantHint:
    "المبلغ محسوب تلقائيًا (مجموع أقساط البنود النشطة) — عدّله إن لزم قبل الطباعة",
  stopZeroMontant: "تنبيه: يوجد زبائن بمبلغ 0 — تحقّق من المبالغ قبل الطباعة",
  stopTotal: "الإجمالي الشهري",
  stopNoSelection: "لم يُختر أي زبون",
  stopPersistHint: "تُحفظ بيانات المُرسِل تلقائيًا على هذا الجهاز",
  stopPrint: "طباعة الطلب",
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
  // ── Onglets de la page : formulaire / arrêt du prélèvement ──
  modeForm: "Formulaire de prélèvement",
  modeStop: "Arrêt du prélèvement",
  stopPageHint:
    "Recherchez les clients par nom ou compte CCP, sélectionnez-les, puis remplissez et imprimez la demande d'arrêt du prélèvement",
  stopComposeHint:
    "Vérifiez les données de la lettre et les montants, puis imprimez la demande",
  // ── Arrêt du prélèvement — étape 1 : sélection des clients ──
  stopStep1Hint:
    "Cliquez sur la carte d'un client pour l'ajouter ou le retirer de la liste d'arrêt",
  stopSelected: "Sélectionnés",
  stopSelectedCount: "Sélectionnés : {{count}}",
  stopClearAll: "Tout effacer",
  stopRemove: "Retirer",
  stopContinue: "Continuer vers la lettre",
  // ── Arrêt du prélèvement — étape 2 : lettre et impression ──
  stopBack: "Retour à la sélection des clients",
  stopLetterInfo: "Données de l'expéditeur",
  stopSender: "Nom et prénom",
  stopSenderHint:
    "Le commerçant — rempli automatiquement depuis les données du magasin",
  stopActivity: "Activité",
  stopActivityHint: "Facultatif — ex. : commerce de matériel informatique",
  stopAccount: "Compte chèque postal",
  stopPhone: "Numéro de téléphone",
  stopCity: "Ville",
  stopDate: "Date",
  stopRowsTitle: "Clients figurant dans le tableau",
  stopMontant: "Montant mensuel",
  stopMontantHint:
    "Montant calculé automatiquement (somme des échéances actives) — modifiable avant impression",
  stopZeroMontant:
    "Attention : des clients ont un montant de 0 — vérifiez avant d'imprimer",
  stopTotal: "Total mensuel",
  stopNoSelection: "Aucun client sélectionné",
  stopPersistHint:
    "Les données de l'expéditeur sont enregistrées automatiquement sur cet appareil",
  stopPrint: "Imprimer la demande",
};
