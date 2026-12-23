// frontend/src/i18n/locales/printUi.ts
// YasFacilite — مفاتيح قسم الطباعة للهيكل الجديد (عربية + فرنسية).
//
// بدل تعديل ملفي الحزم الكاملين (ar.ts / fr.ts)، تُدمج هذه الإضافة
// فوق namespace "print" داخل i18n/index.ts (نفس نمط contractsUi):
//   print: { ...ar.print, ...arPrintUi }
//
// المفاتيح — صفحة الطباعة بعد التقسيم إلى مكوّنات:
//   • الهيكل: خطوات (زبون ← عقد ← طباعة) + تلميحات الصفحة.
//   • PrintStepper (شريط الخطوات الموحد للوضعين): خطوتا وضع التوقيف
//     (stopStepPick / stopStepLetter) + العودة عبر الخطوات (stepBackTo).
//   • CustomerPicker: بحث (مع clearSearch لزر المسح) + شارات فلترة
//     بالفئات المحفوظة في قاعدة البيانات + بطاقات زبائن بدل جدول.
//   • ContractItemPicker: شريط عقود + بطاقات بنود مع فئة كل بند.
//   • PrelevementPreview: معاينة النموذج وزر الطباعة.
//   • وضع «توقيف الاقتطاع» (StopPrelevement*): تبويبا الصفحة +
//     اختيار متعدد للزبائن + اختيار متعدد للعقود لكل زبون (عدة عقود
//     لنفس الزبون تُوقَف معًا، كل عقد صف مستقل برقمه في جدول الرسالة)
//     + الدفع المتبقي لكل عقد كـ Montant mensuel + التعليم التلقائي
//     للأقساط كـ «متوقفة» عند الطباعة + بيانات رسالة التوقيف + الطباعة.

export const arPrintUi = {
  // ── الهيكل — الخطوات والتلميحات ──
  pageHint: "اختر الزبون ← العقد ← البند ثم اطبع النموذج الرسمي",
  stepTwoHint: "اختر العقد من الشريط ثم البند — تظهر المعاينة وزر الطباعة فورًا",
  stepCustomer: "الزبون",
  stepContract: "العقد",
  stepPrint: "الطباعة",
  changeCustomer: "تغيير الزبون",
  // العودة عبر شريط الخطوات — tooltip/aria للخطوات المنجَزة القابلة للنقر
  stepBackTo: "العودة إلى «{{step}}»",
  // ── شريط الخطوات الموحد (PrintStepper) — خطوتا وضع توقيف الاقتطاع ──
  stopStepPick: "اختيار الزبائن",
  stopStepLetter: "الرسالة والطباعة",
  // ── الخطوة 1: البحث والفلترة بالفئات ──
  searchPlaceholder: "ابحث بالاسم أو حساب CCP أو الهاتف…",
  clearSearch: "مسح البحث",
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
    "ابحث عن الزبائن بالاسم أو حساب CCP، اخترهم، ثم اختر لكل زبون العقود المراد إيقاف اقتطاعها (عدة عقود ممكنة) واطبع الرسالة",
  stopComposeHint:
    "اختر لكل زبون عقودًا أو أكثر — كل عقد يظهر صفًا مستقلًا في الجدول برقم العقد والدفع المتبقي، وعند الطباعة تُعلَّم الأقساط كـ «متوقفة» تلقائيًا",
  // ── توقيف الاقتطاع — الخطوة 1: اختيار الزبائن ──
  stopStep1Hint: "اضغط على بطاقة الزبون لإضافته أو إزالته من قائمة التوقيف",
  stopSelected: "المختارون",
  stopSelectedCount: "المختارون: {{count}}",
  stopClearAll: "إلغاء الكل",
  stopRemove: "إزالة",
  stopContinue: "متابعة إلى الرسالة",
  // فشل جلب عقود زبون مختار — كان يُبتلع صامتًا فتبقى العقود فارغة
  stopFetchFailed:
    "تعذّر جلب عقود {{name}} — أزل الزبون ثم أعد اختياره للمحاولة من جديد",
  // ── توقيف الاقتطاع — الخطوة 2: اختيار العقود والرسالة ──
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
  stopRowsTitle: "الزبائن والعقود الموقوفة",
  stopChooseContract: "العقود المراد إيقاف اقتطاعها — يمكن اختيار عدة عقود",
  stopContractId: "رقم العقد",
  stopContractsCount: "العقود الموقوفة",
  stopContractMonthly: "القسط الشهري",
  stopContractRemaining: "المتبقي",
  stopNoContracts: "لا توجد عقود لهذا الزبون — أدخل المبلغ يدويًا",
  stopNoContractSelected: "لم يُختر أي عقد — أدخل المبلغ يدويًا ليظهر صفًا مستقلًا",
  stopSelectAll: "تحديد كل العقود",
  stopClearSelection: "إلغاء تحديد الكل",
  stopMontant: "الدفع المتبقي (Montant mensuel)",
  stopMontantHint:
    "لكل عقد مختار صف مستقل في الجدول برقمه — المبلغ = الدفع المتبقي على العقد ويُحسب تلقائيًا عند الاختيار، ويمكن تعديله يدويًا قبل الطباعة",
  stopZeroMontant: "تنبيه: يوجد صفوف بمبلغ 0 — تحقّق من المبالغ قبل الطباعة",
  stopTotal: "إجمالي الدفع المتبقي",
  stopNoSelection: "لم يُختر أي زبون",
  stopPersistHint: "تُحفظ بيانات المُرسِل تلقائيًا على هذا الجهاز",
  stopPrint: "طباعة الطلب",
  // ── توقيف الاقتطاع — التعليم التلقائي للأقساط كـ «متوقفة» ──
  stopMarkConfirmTitle: "تعليم الأقساط كـ «متوقفة»",
  stopMarkConfirmDesc:
    "عند الطباعة ستُعلَّم كل الأقساط المعلّقة لكل العقود المختارة كـ «متوقفة» تلقائيًا، فتختفي من دورة الاقتطاع الشهرية ومن ملف ETAT BALAYAGE، ويبقى المتبقي ظاهرًا في المتأخرات لحسابه يدويًا. هل تريد المتابعة؟",
  stopMarking: "جارٍ التعليم…",
  stopMarkedToast: "علِّم {{count}} قسط كـ «متوقفة»",
  stopMarkedBadge: "علِّمت {{count}} قسط",
  stopMarkFailed:
    "تعذّر تعليم الأقساط — أُلغيت الطباعة. عالج السبب وأعد المحاولة (التعليم يُكمل من حيث توقف)",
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
  // Retour via la barre d'étapes — tooltip/aria des étapes terminées cliquables
  stepBackTo: "Revenir à « {{step}} »",
  // ── Barre d'étapes unifiée (PrintStepper) — étapes du mode arrêt ──
  stopStepPick: "Sélection des clients",
  stopStepLetter: "Lettre et impression",
  // ── Étape 1 : recherche et filtrage par catégories ──
  searchPlaceholder: "Rechercher par nom, compte CCP ou téléphone…",
  clearSearch: "Effacer la recherche",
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
    "Recherchez les clients par nom ou compte CCP, sélectionnez-les, puis choisissez pour chaque client les contrats à arrêter (plusieurs contrats possibles) et imprimez la lettre",
  stopComposeHint:
    "Choisissez un ou plusieurs contrats par client — chaque contrat apparaît dans le tableau avec son numéro et son reste à payer, et à l'impression les échéances sont marquées « arrêtées » automatiquement",
  // ── Arrêt du prélèvement — étape 1 : sélection des clients ──
  stopStep1Hint:
    "Cliquez sur la carte d'un client pour l'ajouter ou le retirer de la liste d'arrêt",
  stopSelected: "Sélectionnés",
  stopSelectedCount: "Sélectionnés : {{count}}",
  stopClearAll: "Tout effacer",
  stopRemove: "Retirer",
  stopContinue: "Continuer vers la lettre",
  // Échec du chargement des contrats d'un client sélectionné — auparavant silencieux
  stopFetchFailed:
    "Impossible de charger les contrats de {{name}} — retirez puis resélectionnez le client pour réessayer",
  // ── Arrêt du prélèvement — étape 2 : contrats, lettre et impression ──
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
  stopRowsTitle: "Clients et contrats arrêtés",
  stopChooseContract:
    "Contrats dont le prélèvement doit être arrêté — sélection multiple possible",
  stopContractId: "N° contrat",
  stopContractsCount: "Contrats arrêtés",
  stopContractMonthly: "Échéance mensuelle",
  stopContractRemaining: "Reste à payer",
  stopNoContracts:
    "Aucun contrat pour ce client — saisissez le montant manuellement",
  stopNoContractSelected:
    "Aucun contrat sélectionné — saisissez le montant manuellement pour créer une ligne",
  stopSelectAll: "Tout sélectionner",
  stopClearSelection: "Tout désélectionner",
  stopMontant: "Reste à payer (Montant mensuel)",
  stopMontantHint:
    "Chaque contrat sélectionné a sa propre ligne avec son numéro dans le tableau — montant = reste à payer du contrat, calculé automatiquement à la sélection et modifiable avant impression",
  stopZeroMontant:
    "Attention : des lignes ont un montant de 0 — vérifiez avant d'imprimer",
  stopTotal: "Total du reste à payer",
  stopNoSelection: "Aucun client sélectionné",
  stopPersistHint:
    "Les données de l'expéditeur sont enregistrées automatiquement sur cet appareil",
  stopPrint: "Imprimer la demande",
  // ── Arrêt du prélèvement — marquage automatique des échéances « arrêtées » ──
  stopMarkConfirmTitle: "Marquer les échéances comme « arrêtées »",
  stopMarkConfirmDesc:
    "À l'impression, toutes les échéances en attente de tous les contrats sélectionnés seront marquées automatiquement comme « arrêtées » : elles disparaîtront du cycle mensuel de prélèvement et du fichier ETAT BALAYAGE, et le reste à payer demeure visible dans les impayés pour un recouvrement manuel. Continuer ?",
  stopMarking: "Marquage en cours…",
  stopMarkedToast:
    "{{count}} échéance(s) marquée(s) comme « arrêtée »",
  stopMarkedBadge: "{{count}} échéance(s) marquée(s)",
  stopMarkFailed:
    "Impossible de marquer les échéances — impression annulée. Corrigez la cause et réessayez (le marquage reprend où il s'est arrêté)",
};
