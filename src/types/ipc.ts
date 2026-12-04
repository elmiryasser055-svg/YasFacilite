
import type {
  IpcResult,
  Paginated,
  LicenseStatus,
  RetourImportResult,
  InstallmentStatus,
  SyncOperation,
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

  // debits — الدورة الشهرية
  DEBITS_GET_MONTHLY: "debits:getMonthly",
  DEBITS_EXPORT_BALAYAGE: "debits:exportBalayage",
  DEBITS_IMPORT_RETOUR: "debits:importRetour",
  DEBITS_UPDATE_STATUS: "debits:updateStatus",
  // debits — تقسيم القسط (الأجزاء تظهر كسطور مستقلة في ETAT BALAYAGE)
  DEBITS_SPLIT_INSTALLMENT: "debits:splitInstallment",
  DEBITS_UNSPLIT_INSTALLMENT: "debits:unsplitInstallment",

  // dialogs — حوارات النظام (اختيار ملف)
  DIALOG_OPEN_RETOUR_FILE: "dialog:openRetourFile",
  // حوار اختيار ملف المزامنة (.yasync) — نفس النمط
  DIALOG_OPEN_SYNC_FILE: "dialog:openSyncFile",

  // payments
  PAYMENTS_CREATE: "payments:create",
  PAYMENTS_GET_BY_CUSTOMER: "payments:getByCustomer",

  // reports
  REPORTS_GET_PROFIT_REPORT: "reports:getProfitReport",
  REPORTS_GET_MONTHLY_SUMMARY: "reports:getMonthlySummary",
  REPORTS_GET_YEAR_TREND: "reports:getYearTrend",
  // reports — التحصيل والمتأخرات
  REPORTS_GET_COLLECTION_STATS: "reports:getCollectionStats",
  REPORTS_GET_COLLECTION_TREND: "reports:getCollectionTrend",
  REPORTS_GET_OUTSTANDING: "reports:getOutstanding",
  REPORTS_GET_RECEIVABLES_BY_CUSTOMER: "reports:getReceivablesByCustomer",
  REPORTS_GET_RISK_CUSTOMERS: "reports:getRiskCustomers",
  // reports — الأكثر مبيعًا / الزبائن الأكثر شراءً (داخل تبويب الأرباح)
  REPORTS_GET_TOP_PRODUCTS: "reports:getTopProducts",
  REPORTS_GET_TOP_CUSTOMERS: "reports:getTopCustomers",

  // backup
  BACKUP_CREATE: "backup:create",
  BACKUP_LIST: "backups:list",
  BACKUP_RESTORE: "backup:restore",

  // sync — مزامنة بين المحلين عبر ملف (المرحلة 1: نقل الملف،
  // المرحلة 2 ستضيف نفس منطق الدمج فوق HTTP)
  SYNC_GET_STATUS: "sync:getStatus",
  SYNC_EXPORT_FILE: "sync:exportFile",
  SYNC_IMPORT_FILE: "sync:importFile",
  SYNC_GET_HISTORY: "sync:getHistory",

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
}
export interface ByIdInput {
  id: number;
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
  // فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه وصل الاستقطاع.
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
// الفئة = اسم + حساب CCP. يوم الاقتطاع ليس للفئة — يُشتق من تاريخ
// أول اقتطاع للبند (نفس يوم كل شهر)، فالفئة الواحدة تخدم أي يوم.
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
  page?: number;
  status?: InstallmentStatus,
  pageSize?: number;
}
export interface ExportBalayageInput {
  month: number;
  year: number;
  categoryId?: number; // فلتر الفئة — اختياري؛ بدون الفلتر = كل الفئات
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
// حوار اختيار ملف المزامنة (.yasync) — نفس شكل نتيجة RETOUR
export interface OpenSyncFileResult {
  filePath: string | null; // null إذا أُلغي الحوار
}

// --- sync ---
// المزامنة عبر ملف (المرحلة 1): تصدير ملف ‎.yasync من محل، إرساله
// (WhatsApp/Gmail)، ثم استيراده في المحل الآخر فوق بنية change_log.
//
// وضعان للتصدير:
// - "full": نسخة أساس كاملة (كل الجداول النشطة) — تُصدَّر مرة واحدة
//   لمحل جديد فارغ. الاستيراد يرفض full إذا كانت قاعدة المستورد فيها
//   بيانات (حماية من مسح عمل اليوم — لا full/restore فوق قاعدة موجودة).
// - "incremental": التغييرات الجديدة فقط من change_log (ما لم يُعلَّم
//   كمُصدَّر بعد) — الوضع اليومي بعد أول مزامنة.
export type SyncExportMode = "full" | "incremental";

export interface SyncExportInput {
  mode: SyncExportMode;
  // اختياري — تشفير الملف AES-256-GCM بكلمة مرور. الغائب/الفارغ =
  // ملف غير مشفَّر. الملف يحمل حسابات CCP لذا يُنصح بالتشفير دائمًا؛
  // الإلزام من عدمه قرار واجهة (حقل مطلوب/اختياري) دون تغيير العقد.
  password?: string;
}

export interface SyncImportInput {
  filePath: string; // من dialog:openSyncFile
  // كلمة مرور الملف إن كان مشفَّرًا — غائبة للملف المفتوح.
  password?: string;
}

export interface SyncGetHistoryInput {
  limit?: number; // الافتراضي 20 — آخر عمليات التصدير/الاستيراد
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
export interface CollectionStatsInput {
  month: number;
  year: number;
  jourPrel?: 10 | 30; // بدون الفلتر = الفئتان معًا
}
export interface CollectionTrendInput {
  year: number;
  jourPrel?: 10 | 30;
}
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
export interface RestoreBackupResult {
  success: true;
  requiresRestart: true;
}
export interface ExportBalayageResult {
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
// reports — التحصيل والمتأخرات (قنوات اختيارية إضافية)
// المحصّل فعليًا = deducted + manual_paid
// المتأخرات = محجوبة (rejected/opposition/account_closed منتهية)
//           + فائتة (pending تجاوز استحقاقها دون معالجة)
// ============================================================
export interface CollectionStats {
  totalDue: number;        // المطلوب نظريًا (كل الحالات عدا split)
  collectedAmount: number; // المحصّل فعليًا
  collectionRate: number;  // 0-100
  counts: {
    deducted: number;
    rejected: number;
    opposition: number;
    accountClosed: number;
    manualPaid: number;
    pending: number;
  };
  amounts: {
    rejected: number;
    opposition: number;
    accountClosed: number;
    pending: number;
    manualPaid: number;
  };
}

export interface CollectionTrendPoint {
  month: number; // 1-12
  due: number;       // المستحق (يشمل الأقساط المخططة لشهور لم تحن)
  collected: number; // المحصّل
  blocked: number;   // المحجوب (rejected + opposition + account_closed)
}
export interface CollectionTrend {
  points: CollectionTrendPoint[]; // 12 نقطة دائمًا، الشهر الفارغ = 0
  totalDue: number;
  totalCollected: number;
}

export type AgingBucketKey = "1-30" | "31-60" | "61-90" | "90+";
export interface AgingBucket {
  bucket: AgingBucketKey;
  count: number;
  amount: number;
}

// المتأخرات — يخدم OutstandingSection:
// overdue     = متأخر (محجوب + فائت تجاوز استحقاقه)
// dueThisMonth = مستحق هذا الشهر (لم يُحتسم بعد)
// upcoming    = قادم لم يحن استحقاقه بعد
// aging       = توزيع المتأخر حسب الأقدمية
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
// ============================================================

// نتيجة معالجة entry واحد عند الاستيراد:
// - applied:       طُبِّق على القاعدة (insert أو update)
// - skipped:       تجاهَل — entry من هذا الجهاز نفسه (صدى)، أو مكرر
//                  (نفس uuid وupdatedAt)، أو أقدم من الحالة المحلية
// - conflict-won:  تعارض مع تعديل محلي وكسر التعادل لصالح الملف
//                  المستورد (LWW على updatedAt ثم deviceId ثم الحذف
//                  الناعم يغلب، وحالات الدفع النهائية محمية)
// - conflict-lost: تعارض وبقي الوضع المحلي
export type SyncEntryOutcome =
  | "applied"
  | "skipped"
  | "conflict-won"
  | "conflict-lost";

// تفصيل entry واحد للعرض في نافذة ملخص الاستيراد (مثل customers[]
// في RetourImportResult). entityLabel جاهز للعرض مباشرة:
// «زبون: أحمد بن علي» / «عقد FP260012» / «قسط FP260012-03»...
export interface SyncImportEntryDetail {
  uuid: string;
  tableName: string;
  operation: SyncOperation;
  entityLabel: string;
  outcome: SyncEntryOutcome;
}

// إحصاء لكل جدول — يخدم بطاقات الملخص
export interface SyncTableStat {
  tableName: string;
  inserted: number;
  updated: number;
  skipped: number;
}

// sync:exportFile — يفتح حوار حفظ داخليًا (نفس نمط debits:exportBalayage
// مع dialog.showSaveDialog واسم ملف مقترح)؛ إلغاء الحوار يرمي
// BusinessRuleError «تم إلغاء التصدير.» فتظهر كرسالة عادية في toast.
export interface SyncExportResult {
  filePath: string;
  exportId: string; // UUID للملف — يظهر في سجل الاستيراد عند الطرف الآخر
  mode: SyncExportMode;
  entryCount: number; // عدد التغييرات/السجلات المكتوبة في الملف
  encrypted: boolean;
  createdAt: string; // ISO
}

// sync:importFile — ملخص الدمج، يُعرض في Modal ملخص مثل استيراد RETOUR.
// حمايات الدمج المطبقة في backend (اتفاق المرحلة 1):
// LWW على updatedAt مع كسر التعادل بـ deviceId، الحذف الناعم يغلب،
// حالات الدفع النهائية (deducted/manual_paid) لا تُخفَّض، RETOUR
// idempotent عبر processedAt، وحجز نطاقات المراجع reference_allocations.
export interface SyncImportResult {
  exportId: string;
  sourceDeviceName: string; // اسم جهاز المُصدِّر (من جدول devices)
  mode: SyncExportMode;     // full = أساس / incremental = تزايدي
  createdAt: string;        // وقت إنشاء الملف عند المصدر (ISO)
  totalEntries: number;
  applied: number;
  skipped: number;
  conflicts: number;        // conflict-won + conflict-lost
  tables: SyncTableStat[];
  // أول 200 حدث فقط — تفادي ضخامة الحمولة عبر IPC
  details: SyncImportEntryDetail[];
}

// sync:getStatus — بطاقة حالة المزامنة: عدد التغييرات المنتظرة
// للتصدير + تواريخ آخر عملية + اسم هذا الجهاز (من جدول devices
// عبر machineIdHash).
export interface SyncStatusResult {
  deviceName: string;
  pendingChanges: number; // change_log entries غير المُصدَّرة بعد
  lastExportAt: string | null;
  lastImportAt: string | null;
  lastImportSource: string | null; // اسم جهاز آخر استيراد
}

// sync:getHistory — سجل آخر عمليات المزامنة (تصدير واستيراد) للعرض
// في DataTable. للتصدير: appliedCount = المكتوبة في الملف وdeviceName =
// هذا الجهاز. للاستيراد: appliedCount = المُطبَّق فعليًا وdeviceName =
// الجهاز المصدر.
export interface SyncHistoryEntry {
  id: number;
  kind: "export" | "import";
  mode: SyncExportMode;
  filePath: string;
  entryCount: number;
  appliedCount: number;
  skippedCount: number;
  deviceName: string;
  createdAt: string; // ISO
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
  "auth:logout": { input: void; output: SuccessResult };
  "auth:refreshPermissions": { input: void; output: { permissions: string[] } };
  "auth:session": { input: void; output: SessionUserResult };
  "auth:updateProfile": { input: UpdateProfileInput; output: UpdateProfileResult };
  "auth:changePassword": { input: ChangePasswordInput; output: SuccessResult };

  "customers:create": { input: CreateCustomerInput; output: Customer };
  "customers:update": { input: UpdateCustomerInput; output: Customer };
  "customers:delete": { input: ByIdInput; output: SuccessResult };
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
    output: Paginated<Installment> & { serviceVersion?: string };
  };
  "debits:exportBalayage": {
    input: ExportBalayageInput;
    output: ExportBalayageResult;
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
  "dialog:openSyncFile": { input: void; output: OpenSyncFileResult };

  "payments:create": { input: CreatePaymentInput; output: Payment };
  "payments:getByCustomer": { input: ByCustomerIdInput; output: Payment[] };

  "reports:getProfitReport": { input: ProfitReportInput; output: ProfitReport };
  "reports:getMonthlySummary": {
    input: MonthlySummaryInput;
    output: MonthlySummary;
  };
  "reports:getYearTrend": { input: YearTrendInput; output: YearTrend };
  "reports:getCollectionStats": {
    input: CollectionStatsInput;
    output: CollectionStats;
  };
  "reports:getCollectionTrend": {
    input: CollectionTrendInput;
    output: CollectionTrend;
  };
  "reports:getOutstanding": { input: OutstandingInput; output: OutstandingReport };
  "reports:getReceivablesByCustomer": {
    input: ReceivablesByCustomerInput;
    output: Paginated<CustomerReceivable>;
  };
  "reports:getRiskCustomers": {
    input: RiskCustomersInput;
    output: RiskCustomersResult;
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

  // sync — مزامنة الملفات بين المحلين (المرحلة 1)
  "sync:getStatus": { input: void; output: SyncStatusResult };
  "sync:exportFile": { input: SyncExportInput; output: SyncExportResult };
  "sync:importFile": { input: SyncImportInput; output: SyncImportResult };
  "sync:getHistory": {
    input: SyncGetHistoryInput | null;
    output: SyncHistoryEntry[];
  };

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