import type {
  IpcResult,
  Paginated,
  LicenseStatus,
  RetourImportResult,
  InstallmentStatus,
  ContractStatus,
} from "./enums";
import type {
  Store,
  Customer,
  Product,
  Category,
  Contract,
  ContractItem,
  Installment,
  Payment,
} from "./entities";

// ============================================================
// قنوات IPC — Channels
// ============================================================
export const IPC_CHANNELS = {
  // auth
  AUTH_IS_INITIALIZED: "auth:isInitialized",
  AUTH_SETUP_INITIAL: "auth:setupInitial",
  AUTH_LOGIN: "auth:login",
  AUTH_RESUME: "auth:resume",
  AUTH_GET_REMEMBER_ME: "auth:getRememberMe",
  AUTH_SET_REMEMBER_ME: "auth:setRememberMe",
  AUTH_LOGOUT: "auth:logout",
  AUTH_REFRESH_PERMISSIONS: "auth:refreshPermissions",
  AUTH_SESSION: "auth:session",
  AUTH_UPDATE_PROFILE: "auth:updateProfile",
  AUTH_CHANGE_PASSWORD: "auth:changePassword",

  // customers
  CUSTOMERS_CREATE: "customers:create",
  CUSTOMERS_UPDATE: "customers:update",
  CUSTOMERS_DELETE: "customers:delete",
  CUSTOMERS_SEARCH: "customers:search",
  CUSTOMERS_GET: "customers:get",

  // products
  PRODUCTS_CREATE: "products:create",
  PRODUCTS_UPDATE: "products:update",
  PRODUCTS_DELETE: "products:delete",
  PRODUCTS_SEARCH: "products:search",
  PRODUCTS_GET: "products:get",

  // contracts
  CONTRACTS_CREATE_ITEM: "contracts:createItem",
  CONTRACTS_GET_BY_CUSTOMER: "contracts:getByCustomer",
  CONTRACTS_GET: "contracts:get",
  CONTRACT_ITEMS_GET_BY_CONTRACT: "contractItems:getByContract",
  CONTRACT_ITEMS_DELETE: "contractItems:delete",
  // حذف عقد كامل (بنوده وأقساطه معه) — زر «حذف العقد» في صفحة العقود
  CONTRACTS_DELETE: "contracts:delete",
  // دفعات (أقساط) عقد — قسم «دفعات العقد» في صفحة العقود
  CONTRACTS_GET_INSTALLMENTS: "contracts:getInstallments",
  // توقيف اقتطاع عقد — أقساطه المعلّقة تصبح «متوقفة» وحالته وبنوده
  // «الاقتطاع متوقف» (رسالة توقيف الاقتطاع في صفحة الطباعة)
  CONTRACTS_STOP_DEDUCTION: "contracts:stopDeduction",

  // debits — الدورة الشهرية
  DEBITS_GET_MONTHLY: "debits:getMonthly",
  // (القناة باسمها القديم — تصدّر الآن الزبائن الحديثو التسجيل)
  DEBITS_EXPORT_BALAYAGE: "debits:exportBalayage",
  DEBITS_IMPORT_RETOUR: "debits:importRetour",
  DEBITS_UPDATE_STATUS: "debits:updateStatus",
  // debits — تقسيم القسط (الأجزاء تظهر كسطور مستقلة في ETAT BALAYAGE)
  DEBITS_SPLIT_INSTALLMENT: "debits:splitInstallment",
  DEBITS_UNSPLIT_INSTALLMENT: "debits:unsplitInstallment",

  // dialogs — حوارات النظام (اختيار ملف)
  DIALOG_OPEN_RETOUR_FILE: "dialog:openRetourFile",

  // payments
  PAYMENTS_CREATE: "payments:create",
  PAYMENTS_GET_BY_CUSTOMER: "payments:getByCustomer",
  // نظرة عقود الزبون — العقود والبنود مع المتبقي وأسطر أشهر الدفع
  PAYMENTS_GET_CUSTOMER_CONTRACTS: "payments:getCustomerContracts",

  // reports
  REPORTS_GET_PROFIT_REPORT: "reports:getProfitReport",
  REPORTS_GET_MONTHLY_SUMMARY: "reports:getMonthlySummary",
  REPORTS_GET_YEAR_TREND: "reports:getYearTrend",
  // reports — التحصيل والمتأخرات
  // (REPORTS_GET_COLLECTION_STATS / REPORTS_GET_COLLECTION_TREND حذفتا:
  //  قناتان ميتتان لم تستدعِهما الواجهة يومًا ووظيفتهما مكررة مع
  //  getMonthlySummary / getYearTrend — انظر تنظيف collection.service.ts)
  REPORTS_GET_OUTSTANDING: "reports:getOutstanding",
  REPORTS_GET_RECEIVABLES_BY_CUSTOMER: "reports:getReceivablesByCustomer",
  REPORTS_GET_RISK_CUSTOMERS: "reports:getRiskCustomers",
  // reports — الزبائن المتوقفون عن الدفع (عقودهم / دفعاتهم / متبقيهم)
  REPORTS_GET_DELINQUENT_CUSTOMERS: "reports:getDelinquentCustomers",
  // reports — الأكثر مبيعًا / الزبائن الأكثر شراءً (داخل تبويب الأرباح)
  REPORTS_GET_TOP_PRODUCTS: "reports:getTopProducts",
  REPORTS_GET_TOP_CUSTOMERS: "reports:getTopCustomers",

  // backup
  BACKUP_CREATE: "backup:create",
  BACKUP_LIST: "backups:list",
  BACKUP_RESTORE: "backup:restore",

  // sync — مزامنة البيانات بين جهازي المحل عبر ملف ‎.yasx
  // (لقطة كاملة gzip + تشفير AES-256-GCM اختياري — المرحلة 1)
  SYNC_GET_STATUS: "sync:getStatus",
  SYNC_EXPORT_FILE: "sync:exportFile",
  SYNC_INSPECT_FILE: "sync:inspectFile",
  SYNC_IMPORT_FILE: "sync:importFile",

  // licensing
  LICENSE_STATUS: "license:status",
  LICENSE_ACTIVATE: "license:activate",

  // settings
  SETTINGS_GET: "settings:get",
  SETTINGS_GET_ALL: "settings:getAll",
  SETTINGS_SET: "settings:set",

  // categories — فئات الاقتطاع (اسم + حساب CCP لكل فئة)
  CATEGORIES_LIST: "categories:list",
  CATEGORIES_CREATE: "categories:create",
  CATEGORIES_UPDATE: "categories:update",
  CATEGORIES_DELETE: "categories:delete",

  // print — طباعة نموذج DEMANDE DE PRELEVEMENT
  PRINT_GET_PRELEVEMENT_DATA: "print:getPrelevementData",

  // system
  SYSTEM_GET_MODE: "system:getMode",
  SYSTEM_GET_LANGUAGE: "system:getLanguage",
  SYSTEM_SET_LANGUAGE: "system:setLanguage",
  SYSTEM_GET_THEME: "system:getTheme",
  SYSTEM_SET_THEME: "system:setTheme",
} as const;


export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

// ============================================================
// أنواع المدخلات — Inputs (تطابق Zod schemas في backend)
// ============================================================

// --- auth ---
// فئة اقتطاع تُنشأ ضمن التسجيل الأولي (اختيارية — يمكن إضافتها لاحقًا
// من الإعدادات). الفئة = اسم + حساب CCP خاص، تُجلب لاحقًا من قاعدة البيانات.
export interface SetupCategoryInput {
  name: string;
  ccpAccount: string; // 10 digits with leading zeros
  ccpKey?: string;    // 1-2 digits
  notes?: string;
}
export interface SetupInitialInput {
  fullName: string;
  username: string;
  password: string;
  storeName: string;
  storeCcp: string; // 10 digits
  storeCcpKey: string;
  /** فئات الاقتطاع المُدخلة في التسجيل الأولي (اختيارية) */
  categories?: SetupCategoryInput[];
}
export interface LoginInput {
  username: string;
  password: string;
  /** خاصية «تذكرني» — مدى الحياة: بقاء الجلسة عبر إقلاعات التطبيق */
  rememberMe?: boolean;
}

// --- customers ---
export interface CreateCustomerInput {
  firstName: string;
  lastName: string;
  ccp: string;
  ccpKey: string;
  phone?: string;
  address?: string;
  notes?: string;
}
export interface UpdateCustomerInput {
  id: number;
  firstName?: string;
  lastName?: string;
  ccp?: string;
  ccpKey?: string;
  phone?: string;
  address?: string;
  notes?: string;
}
export interface SearchCustomersInput {
  query: string;
  page?: number;
  pageSize?: number;
  // صفحة العقود فقط: يُظهر أيضًا الزبائن المحذوفين الذين ما زالوا يملكون
  // عقدًا غير محذوف (خيار «الإبقاء على عقوده» عند حذف الزبون) — تظهر مع
  // شارة «زبون محذوف» وتُعطّل إضافة عقود جديدة. صفحة الزبائن لا تمرره.
  includeDeleted?: boolean;
  // فلتر فئة الاقتطاع (اختياري — صفحة الطباعة): يُقصّ النتائج على الزبائن
  // الذين لديهم بند واحد فأكثر في هذه الفئة عبر عقد غير محذوف. الفئات
  // تُجلب من قاعدة البيانات (categories:list) وتُعرض كشارات اختيار.
  categoryId?: number;
}
export interface ByIdInput {
  id: number;
}

// customers:delete — deleteContracts يأتي من نافذة الحذف
// («هل تريد حذف عقوده أيضًا؟») — الافتراضي false = حذف الزبون وحده.
export interface DeleteCustomerInput {
  id: number;
  deleteContracts?: boolean;
}

// --- products ---
export interface CreateProductInput {
  name: string;
  description?: string;
  costPrice?: number;
  suggestedPrice?: number;
  category?: string;
  serialNumber?: string;
}
export interface UpdateProductInput {
  id: number;
  name?: string;
  description?: string;
  costPrice?: number;
  suggestedPrice?: number;
  category?: string;
  serialNumber?: string;
}
export interface SearchProductsInput {
  query: string;
  page?: number;
  pageSize?: number;
}

// --- contracts ---
export interface CreateContractItemInput {
  customerId: number;
  productId: number;
  // فئة الاقتطاع — تحدد حساب CCP الموجه إليه وصل الاستقطاع.
  // null أو حذفها = بند على حساب المحل (السلوك القديم).
  categoryId?: number | null;
  sellingPrice: number;
  amount: number;
  nbrEcheance: number;
  // يوم الاقتطاع — اختياري: يُشتق في الـ backend من ddebut
  // (نفس يوم كل شهر، 1-31). لم يعد 10/30.
  jourPrel?: number;
  ddebut: string; // ISO yyyy-mm-dd
  notes?: string;
}
export interface ByCustomerIdInput {
  customerId: number;
}

// --- categories ---
// (تطابق categories.schema.ts في backend)
// الفئة = اسم + حساب CCP. يوم الاقتطاع ليس للفئة — يُشتق من تاريخ أول اقتطاع
// للبند (نفس يوم كل شهر، 1-31)، فالفئة الواحدة تخدم أي يوم.
// الفئات تُسجل من التسجيل الأولي أو الإعدادات وتُجلب من قاعدة البيانات.
export interface CategoryInput {
  name: string;
  ccpAccount: string; // 10 digits with leading zeros
  ccpKey?: string;    // 1-2 digits
  notes?: string;
  isActive?: boolean;
}
export interface UpdateCategoryPayload {
  id: number;
  patch: Partial<CategoryInput>;
}
// مدخل categories:list — كل الفئات أو النشطة فقط (اختيار البنود)
export interface ListCategoriesInput {
  activeOnly?: boolean;
}

// --- debits ---
export interface GetMonthlyDebitsInput {
  month: number; // 1-12
  year: number;
  categoryId?: number; // فلتر الفئة — اختياري؛ بدون الفلتر = كل الفئات
  status?: InstallmentStatus,
  // بحث نصي اختياري بالاسم أو حساب CCP — يُطبّق فوق كل الفلاتر،
  // والإحصائيات المُعادة محسوبة بعد تطبيقه فتبقى متسقة مع القائمة
  search?: string;
  page?: number;
  pageSize?: number;
}
// إحصائيات شاشة الاقتطاعات — تُحسب server-side فوق كل الصفوف المطابقة
// للفلاتر (وليس صفحة عرض الـ 50 فقط)، فتعرض البطاقات أرقام الشهر الحقيقية
export interface DebitsStats {
  total: number;
  totalAmount: number;
  pending: number;
  deducted: number;
  rejected: number;
  opposition: number;
  accountClosed: number;
  manualPaid: number;
}
export interface ExportNewCustomersInput {
  month: number; // شهر التسجيل المطلوب (وليس شهر استحقاق الأقساط)
  year: number; // سنة التسجيل المطلوب
  categoryId?: number; // فلتر الفئة — اختياري؛ يقصّ القائمة على زبائن لهم بند في الفئة
}
export interface ImportRetourInput {
  filePath: string;
}
export interface UpdateInstallmentStatusInput {
  installmentId: number;
  status:
    | "pending"
    | "deducted"
    | "rejected"
    | "opposition"
    | "account_closed"
    | "manual_paid";
}
// --- تقسيم القسط ---
// ملاحظة: "split" غير مسموحة في updateStatus يدويًا عمدًا — تُدار
// حصريًا عبر القناتين أدناه (مطابق لـ splitInstallmentSchema في backend:
// parts بين 2 و 10).
export interface SplitInstallmentInput {
  installmentId: number;
  parts: number; // 2-10
}
export interface UnsplitInstallmentInput {
  installmentId: number; // معرّف الأصل أو أيٍّ من أجزائه
}

// --- dialogs ---
export interface OpenRetourFileResult {
  filePath: string | null; // null إذا أُلغي الحوار
}

// --- sync ---
export interface SyncExportInput {
  password?: string;
}

// sync:inspectFile + sync:importFile — مسار الملف اختياري (بدونه
// يُفتح حوار اختيار الملف) + كلمة مرور الملف إن كان محميًا.
export interface SyncFileInput {
  filePath?: string;
  password?: string;
}

// --- payments ---
export interface CreatePaymentInput {
  customerId: number;
  contractItemId?: number;
  installmentId?: number;
  amount: number;
  paymentMethod: "cash" | "check" | "transfer" | "other";
  paymentDate: string; // ISO yyyy-mm-dd
  notes?: string;
}

// --- payments: نظرة عقود الزبون (payments:getCustomerContracts) ---
// قواعد الحساب مطابقة للتقارير حرفيًا:
//   المحصّل = deducted + manual_paid، استبعاد المحذوف والأصل المقسّم
//   (status="split") — أجزاء التقسيم سطور مستقلة بمراجع FP...-N.
export interface InstallmentOverview {
  id: number;
  reference: string;        // FP... أو FP...-N لأجزاء التقسيم
  sortOrder: number;        // 1-based
  dueDate: string;          // ISO yyyy-mm-dd
  dueMonth: number;         // 1-12
  dueYear: number;
  amount: number;
  status: InstallmentStatus;
  splitIndex: number | null;
  splitTotal: number | null;
}
export interface ContractItemOverview {
  id: number;
  reference: string;            // FP + YY + NNNN + suffix
  productNameSnapshot: string;
  sellingPrice: number;
  amount: number;               // مبلغ القسط الشهري
  nbrEcheance: number;
  jourPrel: number;
  ddebut: string;
  dfin: string;
  status: ContractStatus;
  // الإجماليات من الأقساط الفعلية (نفس تعريف التقارير)
  totalCount: number;
  paidCount: number;
  remainingCount: number;
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  // أسطر أشهر الدفع — تُعرض عند اختيار البند (الطبقة الثالثة)
  installments: InstallmentOverview[];
}
export interface ContractOverview {
  id: number;
  year: number;
  sequence: number;
  ref: string;              // FP + YY + NNNN
  status: ContractStatus;
  items: ContractItemOverview[];
  totals: {
    itemCount: number;
    dueAmount: number;
    paidAmount: number;
    remainingAmount: number;
  };
}
export interface CustomerContractsOverview {
  contracts: ContractOverview[];
}

// --- reports ---
export interface ProfitReportInput {
  year: number;
}
export interface MonthlySummaryInput {
  month: number;
  year: number;
}
export interface YearTrendInput {
  year: number;
}
// --- reports: التحصيل والمتأخرات ---
// (CollectionStatsInput / CollectionTrendInput حُذفتا مع قناتيهما الميتتين)
export interface OutstandingInput {
  asOf?: string; // ISO yyyy-mm-dd — الافتراضي: اليوم
}
export interface ReceivablesByCustomerInput {
  page?: number;
  pageSize?: number;
}
export interface RiskCustomersInput {
  months?: number; // 1-24 — الافتراضي 3
}
// --- reports: الزبائن المتوقفون عن الدفع ---
export interface DelinquentCustomersInput {
  search?: string; // بالاسم أو CCP — نفس فلسفة بحث الزبائن
  severity?: "all" | ReceivableSeverity; // الافتراضي all — missed = قسط فائت غير محجوب
  months?: number; // آخر N أشهر (0 = كل الفترات) — الافتراضي 0
  page?: number;
  pageSize?: number;
}
// --- reports: الأكثر مبيعًا / الزبائن الأكثر شراءً ---
export interface TopProductsInput {
  year: number;
  limit?: number; // الافتراضي 10
}
export interface TopCustomersInput {
  year: number;
  limit?: number; // الافتراضي 10
}

// --- licensing ---
export interface ActivateLicenseInput {
  licenseKey: string;
}

// --- settings ---
export interface SetSettingInput {
  key: string;
  value: string;
}
export interface SetLanguageInput {
  language: "ar" | "fr";
}

// --- print ---
export interface GetPrelevementDataInput {
  contractItemId: number;
}
export interface SetThemeInput {
  theme: "light" | "dark";
}

// ============================================================
// أنواع المخرجات — Outputs
// ============================================================

export interface IsInitializedResult {
  isInitialized: boolean;
}
export interface LoginResult {
  token: string;
  userId: number;
  role: "owner" | "cashier";
  permissions: string[];
  storeId: number;
  storeName: string;
}
// --- الحساب (تبويب الحساب في الإعدادات) — بيانات المستخدم الحالي ---
export interface SessionUserResult {
  id: number;
  username: string;
  fullName: string;
  role: "owner" | "cashier";
}
export interface UpdateProfileInput {
  username: string;
  fullName: string;
}
export interface UpdateProfileResult {
  id: number;
  username: string;
  fullName: string;
}
export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}
export interface SuccessResult {
  success: true;
}
// contracts:delete — إحصائيات ما حُذف لعرضها في رسالة النجاح
// (حذف ناعم: العقد + بنوده + أقساطه تختفي من القوائم والتقارير).
export interface DeleteContractResult {
  success: true;
  itemsDeleted: number;
  installmentsDeleted: number;
}
// contracts:stopDeduction — توقيف اقتطاع عقد (رسالة توقيف الاقتطاع):
// عدد الأقساط التي علّمت «متوقفة» فعليًا (كانت pending). العقد وبنوده
// النشطة تصبح «الاقتطاع متوقف» في قاعدة البيانات (transaction ذرّية).
export interface StopContractDeductionResult {
  success: true;
  installmentsStopped: number;
}
// customers:delete — نفس الإحصائيات + عدد العقود (0 عند الإبقاء عليها)
export interface DeleteCustomerResult {
  success: true;
  contractsDeleted: number;
  itemsDeleted: number;
  installmentsDeleted: number;
}
export interface RestoreBackupResult {
  success: true;
  requiresRestart: true;
}
export interface ExportNewCustomersResult {
  filePath: string;
  rowCount: number;
}
// license:activate — النجاح يُرجع بيانات الترخيص (data)، الفشل يُلتقط
// في IpcResult.error (ok: false). لا حاجة لـ ActivateLicenseError كـ output
// لأن withErrorHandling يلفّ الفشل في IpcResult موحّد لكل القنوات.
export interface ActivateLicenseResult {
  clientName: string;
  expiresAt: string;
}
export interface SystemModeResult {
  mode: "standalone";
}
export interface LanguageResult {
  language: "ar" | "fr";
}
export interface ThemeResult {
  theme: "light" | "dark";
}

// --- categories ---
// شكل الاستجابة مطابق لـ CategoryDto من categories.service.ts
// (بدون uuid/sync fields — الواجهة لا تحتاجها)
export interface CategoryResult {
  id: number;
  name: string;
  /** حساب CCP الخاص بالفئة (10 أرقام مع الأصفار البادئة) */
  ccpAccount: string;
  ccpKey: string;
  notes: string | null;
  isActive: boolean;
  updatedAt: string;
}

// --- debits: تقسيم القسط ---
// debits:splitInstallment — عدد الأجزاء ومبلغ الجزء الأساسي (للتوست)
export interface SplitInstallmentResult {
  success: true;
  parts: number;
  partAmount: number;
}
// debits:unsplitInstallment — مبلغ القسط الأصلي المستعاد (للتوست)
export interface UnsplitInstallmentResult {
  success: true;
  restoredAmount: number;
}

// --- print ---
// بيانات نموذج DEMANDE DE PRELEVEMENT المطبوع. تطابق PrelevementFormData
// في components/print/PrelevementForm.tsx.
export interface PrelevementData {
  // الزبون
  nom: string;
  prenom: string;
  beneficiaire: string; // الاسم الكامل للزبون المستفيد (nom + prenom) — تستهلكه PrintPage و PrelevementPrintModal
  ccpA: string;
  cleA: string;
  // المُستفِد (المحل أو الفئة — حسب توجيه البند)
  ccpB: string;
  cleB: string;
  // فئة الاقتطاع — null إن كان البند على حساب المحل مباشرة
  categoryName: string | null;
  // خطة الأقساط — يوم الاقتطاع الفعلي (مشتق من ddebut، 1-31)
  jourPrel: number;
  ddebut: string; // dd-mm-yyyy
  montant: number;
  nbrEcheance: number;
  // المرجع
  reference: string;
  // التوقيع
  faitLieu: string;
  faitDate: string; // dd-mm-yyyy
  // معرّفات للمرجعية
  contractItemId: number;
  contractId: number;
  customerId: number;
  storeId: number;
}

export interface ProfitReport {
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  items: Array<{
    productName: string;
    sellingPrice: number;
    costPrice: number | null;
    profit: number;
    date: string;
  }>;
}

// ============================================================
// reports — الملخص الشهري الموسّع
// يخدم MonthlySummarySection: بطاقات الإجماليات + نسبة التحصيل
// مع تفصيل فئتي الاقتطاع + تفصيل الحالات.
// المحصّل فعليًا = deducted + manual_paid
// كل الحسابات تستثني split وsoft-deleted
// ============================================================
export interface StatusStat {
  status: string; // deducted | manual_paid | pending | rejected | opposition | account_closed
  count: number;
  amount: number;
}

export interface JourPrelBreakdown {
  jourPrel: 10 | 30;
  totalDue: number;
  collected: number;
  collectionRate: number; // 0-100
}

export interface MonthlySummary {
  totalDue: number;       // المطلوب نظريًا للشهر (عدا split والمحذوف)
  totalCount: number;     // عدد الأقساط
  collected: number;      // المحصّل فعليًا (deducted + manual_paid)
  collectionRate: number; // 0-100
  pending: number;        // مبلغ المنتظر
  pendingCount: number;   // عدد المنتظر
  totalRejected: number;  // مبلغ المرفوض
  rejectedCount: number;  // عدد المرفوض
  totalAmount: number;    // إجمالي كل الحالات (0 = لا بيانات)
  jourPrelBreakdown: JourPrelBreakdown[]; // تفصيل J10 / J30
  statuses: StatusStat[];                 // تفصيل الحالات
}

// ============================================================
// reports — اتجاه السنة (12 نقطة شهرية دائمًا)
// يخدم YearTrendSection: الرسم بالأعمدة + الجدول التفصيلي.
// ============================================================
export interface MonthTrendPoint {
  month: number; // 1-12
  totalDue: number;
  collected: number;
  pending: number;
  collectionRate: number; // 0-100
}
export interface YearTrend {
  months: MonthTrendPoint[];
}

// ============================================================
// reports — المتأخرات (يخدم OutstandingSection)
// تعريف «المتأخر» موحّد مع «المتأخرات حسب الزبون» و«المتوقفون عن
// الدفع»: كل قسط غير محصّل (pending / rejected / opposition /
// account_closed) فات استحقاقه — بلا محذوف ولا split.
// البطاقات الثلاث متفريقلة (كل قسط في بطاقة واحدة فقط):
//   overdue     = غير محصّل فات استحقاقه (الحالات الأربع)
//   dueThisMonth = معلّق لم يحن اقتطاعه بعد وسيُقتطع في بقية الشهر
//   upcoming    = معلّق استحقاقه في الأشهر اللاحقة
//   aging       = توزيع المتأخر حسب الأقدمية
// ============================================================
export type AgingBucketKey = "1-30" | "31-60" | "61-90" | "90+";
export interface AgingBucket {
  bucket: AgingBucketKey;
  count: number;
  amount: number;
}
export interface OutstandingReport {
  overdueAmount: number;
  overdueCount: number;
  dueThisMonthAmount: number;
  dueThisMonthCount: number;
  upcomingAmount: number;
  upcomingCount: number;
  aging: AgingBucket[];
}

// ============================================================
// reports — المتأخرات حسب الزبون (داخل تبويب المتأخرات)
// يخدم ReceivablesByCustomerSection: تجميع الأقساط المتأخرة
// (محجوبة + فائتة) لكل زبون مع أسوأ حالة.
// ============================================================
export type ReceivableSeverity = "account_closed" | "opposition" | "rejected" | "missed";
export interface CustomerReceivable {
  customerId: number;
  customerName: string;
  ccp: string;
  ccpKey: string;
  totalCount: number;
  totalAmount: number;
  rejectedCount: number;
  oppositionCount: number;
  accountClosedCount: number;
  missedCount: number;
  worstSeverity: ReceivableSeverity;
  oldestDueDate: string | null;
}

// ============================================================
// reports — الزبائن المتوقفون عن الدفع (تبويب خاص)
// تعريف المتوقف: لديه أقساط فات استحقاقها ولم تُحصّل بعد.
// overdue   = المتأخر الفائت غير المحصّل (سبب الإدراج في القائمة)
// remaining = المتبقي الكلي على عقوده (متأخر + أقساط قادمة لم تُقتطع)
// paid      = الدفعات المحصّلة منه (اقتطاعات ناجحة + دفع يدوي)
// ============================================================
export interface DelinquentCustomer {
  customerId: number;
  customerName: string;
  ccp: string;
  ccpKey: string;
  contractsCount: number;
  contractRefs: string[]; // FP + YY + NNNN — عقود تحمل المتبقي
  overdueCount: number;
  overdueAmount: number;
  missedCount: number;
  rejectedCount: number;
  oppositionCount: number;
  accountClosedCount: number;
  remainingCount: number;
  remainingAmount: number;
  paidCount: number;
  paidAmount: number;
  worstSeverity: ReceivableSeverity;
  oldestDueDate: string | null; // أقدم استحقاق متأخر
  lastDueDate: string | null; // آخر استحقاق غير محصّل
}
// الإجماليات فوق كل الزبائن المطابقين (لا صفحة العرض فقط)
export interface DelinquentTotals {
  customers: number;
  remainingAmount: number;
  overdueAmount: number;
  overdueCount: number;
  paidAmount: number;
  paidCount: number;
}

// ============================================================
// reports — زبائن الخطر (تكرار الأعطاب خلال الفترة)
// يخدم RiskCustomersSection.
// ============================================================
export interface RiskCustomerStat {
  customerId: number;
  name: string;
  ccp: string;
  rejectedCount: number;
  oppositionCount: number;
  accountClosedCount: number;
  totalAmount: number;
  lastIssueDate: string | null;
}
export interface RiskCustomersResult {
  items: RiskCustomerStat[];
}

// ============================================================
// reports — الأكثر مبيعًا / الزبائن الأكثر شراءً (داخل تبويب الأرباح)
// totalCost / totalProfit: null عندما يكون البند بلا سعر تكلفة،
// أو عندما لا يملك المستخدم صلاحية reports.costView.
// ============================================================
export interface TopProduct {
  rank: number;
  productId: number;
  productName: string;
  itemsCount: number;
  totalSelling: number;
  totalCost: number | null;
  totalProfit: number | null;
}
export interface TopProductsResult {
  items: TopProduct[];
}

export interface TopCustomer {
  rank: number;
  customerId: number;
  name: string;
  ccp: string;
  itemsCount: number;
  totalSelling: number;
}
export interface TopCustomersResult {
  items: TopCustomer[];
}

export interface BackupFile {
  name: string;
  path: string;
  size: number;
  date: string; // ISO
}

// ============================================================
// sync — نتائج المزامنة عبر الملف (المرحلة 1)
// الأنواع هنا تطابق interfaces في backend/modules/sync/sync.service.ts
// و syncCore.ts حرفيًا — أي تعديل في الخدمة يُرافقه تعديل هنا.
// ============================================================

// sync:getStatus — حالة المزامنة على هذا الجهاز:
// هوية الجهاز والمحل + عدّ صفوف كل جدول + آخر عمليات التصدير/الاستيراد.
export interface SyncStatusResult {
  device: { uuid: string; name: string };
  store: { name: string; ccp: string };
  appVersion: string;
  counts: {
    categories: number;
    products: number;
    customers: number;
    contracts: number;
    contract_items: number;
    installments: number;
    payments: number;
  };
  lastExportAt: string | null;
  lastImportAt: string | null;
  lastImportSummary: {
    at: string;
    fileName: string;
    inserted: Record<string, number>;
    updated: Record<string, number>;
    keptLocalStatus: number;
    errorCount: number;
  } | null;
}

// sync:exportFile — يفتح حوار حفظ داخليًا (dialog.showSaveDialog مع
// اسم ملف مقترح YasSync_..._.yasx). canceled=true عند إلغاء الحوار
// (تُتجاهل في الواجهة دون toast).
export interface SyncExportResult {
  canceled: boolean;
  filePath?: string;
  fileName?: string;
  totalRows?: number;
  tableCounts?: Record<string, number>;
  exportedAt?: string;
}

// sync:inspectFile — فحص ملف ورد وعرض ملخصه قبل التطبيق (بدون دمج).
// passwordError=true = فشل فك التشفير بسبب كلمة مرور خاطئة — عندها
// حقول الملخص فارغة («؟») وتعرض الواجهة خطأً في حقل كلمة المرور.
export interface SyncInspectFile {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  encrypted: boolean;
  storeName: string;
  storeCcp: string;
  exporterName: string;
  exportedAt: string;
  appVersion: string;
  totalRows: number;
  tableCounts: Record<string, number>;
  storeMatches: boolean; // الملف من نفس المحل المسجّل محليًا؟
  passwordError: boolean;
}
export interface SyncInspectResult {
  canceled: boolean; // أُلغي حوار اختيار الملف
  file?: SyncInspectFile;
}

// ملخص الدمج بعد sync:importFile — تطابق ImportSummary في syncCore.ts.
// قواعد الدمج: LWW على updatedAt ثم version ثم uuid جهاز المنشأ،
// صفوف صدى الجهاز المحلي تُتخطى، حالة القسط المحسومة لا ترجع pending،
// وتعارض القيود الفريدة (CCP/مرجع/إيصال) يُبقي الصف المحلي.
export interface SyncImportSummary {
  totalRows: number;
  inserted: Record<string, number>; // جديد لكل جدول
  updated: Record<string, number>;  // محدث لكل جدول
  skippedOlder: number;             // الوارد أقدم من المحلي — تجاهل
  skippedSelf: number;              // صفوف صدى من هذا الجهاز نفسه
  keptLocalStatus: number;          // حماية حالة القسط المحسومة
  errors: { table: string; uuid: string; message: string }[];
  errorCount: number;
  storeRealigned: boolean;
  peerDevicesRegistered: number;
}

// sync:importFile — canceled=true عند إلغاء الاختيار.
export interface SyncImportResult {
  canceled: boolean;
  fileName?: string;
  summary?: SyncImportSummary;
}

// ============================================================
// خريطة IPC — IPC Contract Map
// معجم يربط كل قناة بزوج (Input, Output).
// يُستخرج منه النوعان IpcInput<C> و IpcOutput<C>.
// ============================================================
export interface IpcContract {
  "auth:isInitialized": { input: void; output: IsInitializedResult };
  "auth:setupInitial": { input: SetupInitialInput; output: SuccessResult };
  "auth:login": { input: LoginInput; output: LoginResult };
  "auth:resume": { input: { token: string }; output: LoginResult };
  "auth:getRememberMe": { input: void; output: { enabled: boolean } };
  "auth:setRememberMe": {
    input: { enabled: boolean };
    output: { enabled: boolean };
  };
  "auth:logout": { input: void; output: SuccessResult };
  "auth:refreshPermissions": { input: void; output: { permissions: string[] } };
  "auth:session": { input: void; output: SessionUserResult };
  "auth:updateProfile": { input: UpdateProfileInput; output: UpdateProfileResult };
  "auth:changePassword": { input: ChangePasswordInput; output: SuccessResult };

  "customers:create": { input: CreateCustomerInput; output: Customer };
  "customers:update": { input: UpdateCustomerInput; output: Customer };
  "customers:delete": { input: DeleteCustomerInput; output: DeleteCustomerResult };
  "customers:search": {
    input: SearchCustomersInput;
    output: Paginated<Customer>;
  };
  "customers:get": { input: ByIdInput; output: Customer };

  "products:create": { input: CreateProductInput; output: Product };
  "products:update": { input: UpdateProductInput; output: Product };
  "products:delete": { input: ByIdInput; output: SuccessResult };
  "products:search": { input: SearchProductsInput; output: Paginated<Product> };
  "products:get": { input: ByIdInput; output: Product };

  "contracts:createItem": {
    input: CreateContractItemInput;
    output: ContractItem;
  };
  "contracts:getByCustomer": { input: ByCustomerIdInput; output: Contract[] };
  "contracts:get": { input: ByIdInput; output: Contract };
  "contractItems:getByContract": { input: ByIdInput; output: ContractItem[] };
  "contractItems:delete": { input: ByIdInput; output: SuccessResult };
  // حذف عقد كامل — العقد + بنوده + أقساطه (زر «حذف العقد» في صفحة العقود)
  "contracts:delete": { input: ByIdInput; output: DeleteContractResult };
  // دفعات (أقساط) عقد — كل أقساط بنود العقد (الأصل المقسّم مستبعد)
  "contracts:getInstallments": { input: ByIdInput; output: Installment[] };
  // توقيف اقتطاع عقد — أقساطه المعلّقة تصبح «متوقفة» + العقد وبنوده
  // «الاقتطاع متوقف» (رسالة توقيف الاقتطاع في صفحة الطباعة)
  "contracts:stopDeduction": {
    input: ByIdInput;
    output: StopContractDeductionResult;
  };

  // categories — فئات الاقتطاع
  "categories:list": {
    input: ListCategoriesInput | null;
    output: CategoryResult[];
  };
  "categories:create": { input: CategoryInput; output: CategoryResult };
  "categories:update": {
    input: UpdateCategoryPayload;
    output: CategoryResult;
  };
  "categories:delete": { input: ByIdInput; output: SuccessResult };

  "debits:getMonthly": {
    input: GetMonthlyDebitsInput;
    // serviceVersion — علامة إصدار خدمة الاقتطاع الخلفية؛ الواجهة تحذر
    // إن غابت أو اختلفت (نسخة debits.service.ts قديمة).
    // stats — إحصائيات كل الأقساط المطابقة (server-side)؛ الواجهة تستعملها
    // للبطاقات وتعود للحساب المحلي من صفحة العرض إن غابت (باك-إند قديم).
    output: Paginated<Installment> & {
      serviceVersion?: string;
      stats?: DebitsStats;
    };
  };
  "debits:exportBalayage": {
    input: ExportNewCustomersInput;
    output: ExportNewCustomersResult;
  };
  "debits:importRetour": {
    input: ImportRetourInput;
    output: RetourImportResult;
  };
  "debits:updateStatus": {
    input: UpdateInstallmentStatusInput;
    output: SuccessResult;
  };
  "debits:splitInstallment": {
    input: SplitInstallmentInput;
    output: SplitInstallmentResult;
  };
  "debits:unsplitInstallment": {
    input: UnsplitInstallmentInput;
    output: UnsplitInstallmentResult;
  };

  "dialog:openRetourFile": { input: void; output: OpenRetourFileResult };

  "payments:create": { input: CreatePaymentInput; output: Payment };
  "payments:getByCustomer": { input: ByCustomerIdInput; output: Payment[] };
  // نظرة عقود الزبون — العقود والبنود مع المتبقي وأسطر أشهر الدفع
  "payments:getCustomerContracts": {
    input: ByCustomerIdInput;
    output: CustomerContractsOverview;
  };

  "reports:getProfitReport": { input: ProfitReportInput; output: ProfitReport };
  "reports:getMonthlySummary": {
    input: MonthlySummaryInput;
    output: MonthlySummary;
  };
  "reports:getYearTrend": { input: YearTrendInput; output: YearTrend };
  // (reports:getCollectionStats / reports:getCollectionTrend حُذفتا مع
  //  قناتيهما الميتتين — انظر تنظيف collection.service.ts)
  "reports:getOutstanding": { input: OutstandingInput; output: OutstandingReport };
  "reports:getReceivablesByCustomer": {
    input: ReceivablesByCustomerInput;
    output: Paginated<CustomerReceivable>;
  };
  "reports:getRiskCustomers": {
    input: RiskCustomersInput;
    output: RiskCustomersResult;
  };
  "reports:getDelinquentCustomers": {
    input: DelinquentCustomersInput;
    output: Paginated<DelinquentCustomer> & { totals: DelinquentTotals };
  };
  "reports:getTopProducts": {
    input: TopProductsInput;
    output: TopProductsResult;
  };
  "reports:getTopCustomers": {
    input: TopCustomersInput;
    output: TopCustomersResult;
  };

  "backup:create": { input: void; output: { filePath: string } };
  "backups:list": { input: void; output: BackupFile[] };
  "backup:restore": {
    input: { backupPath: string };
    output: RestoreBackupResult;
  };

  // sync — مزامنة البيانات عبر ملف ‎.yasx (المرحلة 1)
  "sync:getStatus": { input: void; output: SyncStatusResult };
  "sync:exportFile": { input: SyncExportInput; output: SyncExportResult };
  "sync:inspectFile": { input: SyncFileInput; output: SyncInspectResult };
  "sync:importFile": { input: SyncFileInput; output: SyncImportResult };

  "license:status": { input: void; output: LicenseStatus };
  "license:activate": {
    input: ActivateLicenseInput;
    output: ActivateLicenseResult;
  };

  "settings:get": { input: { key: string }; output: string };
  "settings:getAll": { input: void; output: Record<string, string> };
  "settings:set": {
    input: SetSettingInput;
    output: { key: string; value: string };
  };

  "print:getPrelevementData": {
    input: GetPrelevementDataInput;
    output: PrelevementData;
  };

  "system:getMode": { input: void; output: SystemModeResult };
  "system:getLanguage": { input: void; output: LanguageResult };
  "system:setLanguage": { input: SetLanguageInput; output: LanguageResult };
  "system:getTheme": { input: void; output: ThemeResult };
  "system:setTheme": { input: SetThemeInput; output: ThemeResult };
}

// استخراج النوعين من المعجم.
export type IpcInput<C extends IpcChannel> = IpcContract[C]["input"];
export type IpcOutput<C extends IpcChannel> = IpcContract[C]["output"];

// النتيجة الملفوفة بالـ IpcResult<T>:
export type IpcResponse<C extends IpcChannel> = IpcResult<IpcOutput<C>>;
