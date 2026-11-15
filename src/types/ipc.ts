// frontend/src/types/ipc.ts
// YasFacilite — عقد IPC: قائمة كل القنوات + المدخلات + المخرجات.
// مصدر الحقيقة الموحّد لكل استدعاءات backend من الـ frontend.
// كل قناة هنا يجب أن تطابق ipcMain.handle في الـ backend.

import type { IpcResult, Paginated, LicenseStatus, RetourImportResult } from "./enums";
import type {
  Store,
  Customer,
  Product,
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

  // dialogs — حوارات النظام (اختيار ملف)
  DIALOG_OPEN_RETOUR_FILE: "dialog:openRetourFile",

  // payments
  PAYMENTS_CREATE: "payments:create",
  PAYMENTS_GET_BY_CUSTOMER: "payments:getByCustomer",

  // reports
  REPORTS_GET_PROFIT_REPORT: "reports:getProfitReport",
  REPORTS_GET_MONTHLY_SUMMARY: "reports:getMonthlySummary",

  // backup
  BACKUP_CREATE: "backup:create",
  BACKUP_LIST: "backups:list",
  BACKUP_RESTORE: "backup:restore",

  // licensing
  LICENSE_STATUS: "license:status",
  LICENSE_ACTIVATE: "license:activate",

  // settings
  SETTINGS_GET: "settings:get",
  SETTINGS_GET_ALL: "settings:getAll",
  SETTINGS_SET: "settings:set",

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
export interface SetupInitialInput {
  fullName: string;
  username: string;
  password: string;
  storeName: string;
  storeCcp: string;         // 10 digits
  storeCcpKey: string;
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
  sellingPrice: number;
  amount: number;
  nbrEcheance: number;
  jourPrel: 10 | 30;
  ddebut: string;          // ISO yyyy-mm-dd
  notes?: string;
}
export interface ByCustomerIdInput {
  customerId: number;
}

// --- debits ---
export interface GetMonthlyDebitsInput {
  month: number;           // 1-12
  year: number;
  jourPrel: 10 | 30;
  page?: number;
  pageSize?: number;
}
export interface ExportBalayageInput {
  month: number;
  year: number;
  jourPrel: 10 | 30;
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

// --- dialogs ---
export interface OpenRetourFileResult {
  filePath: string | null;     // null إذا أُلغي الحوار
}

// --- payments ---
export interface CreatePaymentInput {
  customerId: number;
  contractItemId?: number;
  installmentId?: number;
  amount: number;
  paymentMethod: "cash" | "check" | "transfer" | "other";
  paymentDate: string;       // ISO yyyy-mm-dd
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

// --- print ---
// بيانات نموذج DEMANDE DE PRELEVEMENT المطبوع. تطابق PrelevementFormData
// في components/print/PrelevementForm.tsx.
export interface PrelevementData {
  // الزبون
  nom: string;
  prenom: string;
  ccpA: string;
  cleA: string;
  // المحل
  ccpB: string;
  cleB: string;
  // خطة الأقساط
  jourPrel: 10 | 30;
  ddebut: string;       // dd-mm-yyyy
  montant: number;
  nbrEcheance: number;
  // المرجع
  reference: string;
  // التوقيع
  faitLieu: string;
  faitDate: string;      // dd-mm-yyyy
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
export interface MonthlySummary {
  totalDeducted: number;
  totalRejected: number;
  totalPending: number;
  totalAmount: number;
}

export interface BackupFile {
  name: string;
  path: string;
  size: number;
  date: string;             // ISO
}

// ============================================================
// خريطة IPC — IPC Contract Map
// معجم يربط كل قناة بزوج (Input, Output).
// يُستخرج منه النوعين IpcInput<C> و IpcOutput<C>.
// ============================================================

export interface IpcContract {
  "auth:isInitialized":          { input: void;       output: IsInitializedResult };
  "auth:setupInitial":            { input: SetupInitialInput;  output: SuccessResult };
  "auth:login":                   { input: LoginInput;          output: LoginResult };
  "auth:logout":                  { input: void;                output: SuccessResult };
  "auth:refreshPermissions":      { input: void;                output: { permissions: string[] } };

  "customers:create":             { input: CreateCustomerInput; output: Customer };
  "customers:update":             { input: UpdateCustomerInput; output: Customer };
  "customers:delete":             { input: ByIdInput;          output: SuccessResult };
  "customers:search":             { input: SearchCustomersInput; output: Paginated<Customer> };
  "customers:get":                { input: ByIdInput;          output: Customer };

  "products:create":              { input: CreateProductInput; output: Product };
  "products:update":              { input: UpdateProductInput; output: Product };
  "products:delete":              { input: ByIdInput;          output: SuccessResult };
  "products:search":              { input: SearchProductsInput; output: Paginated<Product> };
  "products:get":                 { input: ByIdInput;          output: Product };

  "contracts:createItem":         { input: CreateContractItemInput; output: ContractItem };
  "contracts:getByCustomer":      { input: ByCustomerIdInput;  output: Contract[] };
  "contracts:get":                { input: ByIdInput;          output: Contract };
  "contractItems:getByContract":  { input: ByIdInput;          output: ContractItem[] };
  "contractItems:delete":         { input: ByIdInput;          output: SuccessResult };

  "debits:getMonthly":            { input: GetMonthlyDebitsInput; output: Paginated<Installment> };
  "debits:exportBalayage":        { input: ExportBalayageInput; output: ExportBalayageResult };
  "debits:importRetour":          { input: ImportRetourInput;   output: RetourImportResult };
  "debits:updateStatus":          { input: UpdateInstallmentStatusInput; output: SuccessResult };

  "dialog:openRetourFile":        { input: void;               output: OpenRetourFileResult };

  "payments:create":             { input: CreatePaymentInput; output: Payment };
  "payments:getByCustomer":      { input: ByCustomerIdInput;   output: Payment[] };

  "reports:getProfitReport":     { input: ProfitReportInput;   output: ProfitReport };
  "reports:getMonthlySummary":   { input: MonthlySummaryInput; output: MonthlySummary };

  "backup:create":               { input: void;                output: { filePath: string } };
  "backups:list":                { input: void;                output: BackupFile[] };
  "backup:restore":              { input: { backupPath: string }; output: RestoreBackupResult };

  "license:status":              { input: void;                output: LicenseStatus };
  "license:activate":           { input: ActivateLicenseInput; output: ActivateLicenseResult };

  "settings:get":                { input: { key: string };     output: string };
  "settings:getAll":             { input: void;                output: Record<string, string> };
  "settings:set":                { input: SetSettingInput;     output: { key: string; value: string } };

  "print:getPrelevementData":    { input: GetPrelevementDataInput; output: PrelevementData };

  "system:getMode":              { input: void;                output: SystemModeResult };
  "system:getLanguage":         { input: void;                output: LanguageResult };
  "system:setLanguage":         { input: SetLanguageInput;    output: LanguageResult };
  "system:getTheme":            { input: void;                output: ThemeResult };
  "system:setTheme":            { input: SetThemeInput;       output: ThemeResult };
}

// استخراج النوعين من المعجم.
export type IpcInput<C extends IpcChannel> = IpcContract[C]["input"];
export type IpcOutput<C extends IpcChannel> = IpcContract[C]["output"];

// النتيجة الملفوفة بالـ IpcResult<T>:
export type IpcResponse<C extends IpcChannel> = IpcResult<IpcOutput<C>>;
