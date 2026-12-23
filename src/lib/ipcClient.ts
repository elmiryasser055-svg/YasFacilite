// frontend/src/lib/ipcClient.ts
// YasFacilite — واجهة عميل IPC موقّعة الأنواع.
// كل دالة هنا تطابق قناة في types/ipc.ts وتمرّر عبر transport.invoke.
// الفائدة: استدعاء كـ customers.search({ query: "..." }) بدل invoke("customers:search", ...).

import { invoke, unwrap } from "./transport";
import { IPC_CHANNELS } from "../types/ipc";
import type {
  IpcChannel,
  IpcInput,
  IpcOutput,
  IpcResponse,
} from "../types/ipc";

// ============================================================
// Helper — استدعاء قناة وإرجاع IpcResponse ملفوفاً
// ============================================================
// يستعمله ipcClient لكل قناة. يبقي النتيجة كما هيّأها الـ backend
// (IpcResult<T>) ليقرأها useIpcQuery/useIpcMutation دون فكّ مزدوج.

async function call<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>
): Promise<IpcResponse<C>> {
  return (await invoke(channel, input)) as IpcResponse<C>;
}

// ============================================================
// Helper — استدعاء وإرجاع البيانات مباشرةً (يفكّ IpcResult)
// ============================================================
// يُستعمل في الحالات النادرة التي لا نريد فيها فحص ok/error بشكل صريح
// (مثلاً: استدعاءات داخلية في gates).

export async function callUnwrapped<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>
): Promise<IpcOutput<C>> {
  const res = await call(channel, input);
  return unwrap(res, channel);
}

// ============================================================
// auth
// ============================================================
export const authApi = {
  isInitialized: () =>
    callUnwrapped(IPC_CHANNELS.AUTH_IS_INITIALIZED, null as never),

  setupInitial: (input: IpcInput<typeof IPC_CHANNELS.AUTH_SETUP_INITIAL>) =>
    callUnwrapped(IPC_CHANNELS.AUTH_SETUP_INITIAL, input),

  login: (input: IpcInput<typeof IPC_CHANNELS.AUTH_LOGIN>) =>
    callUnwrapped(IPC_CHANNELS.AUTH_LOGIN, input),

  // استرجاع الجلسة المُذكَرة (تذكرني — مدى الحياة) عند الإقلاع
  resume: (input: IpcInput<typeof IPC_CHANNELS.AUTH_RESUME>) =>
    callUnwrapped(IPC_CHANNELS.AUTH_RESUME, input),

  // حالة «تذكرني» — تبويب الحساب في الإعدادات
  getRememberMe: () =>
    callUnwrapped(IPC_CHANNELS.AUTH_GET_REMEMBER_ME, null as never),

  // تفعيل/إلغاء «تذكرني» من الإعدادات
  setRememberMe: (
    input: IpcInput<typeof IPC_CHANNELS.AUTH_SET_REMEMBER_ME>
  ) => callUnwrapped(IPC_CHANNELS.AUTH_SET_REMEMBER_ME, input),

  logout: () =>
    callUnwrapped(IPC_CHANNELS.AUTH_LOGOUT, null as never),

  refreshPermissions: () =>
    callUnwrapped(IPC_CHANNELS.AUTH_REFRESH_PERMISSIONS, null as never),
};

// ============================================================
// customers
// ============================================================
export const customersApi = {
  create: (input: IpcInput<typeof IPC_CHANNELS.CUSTOMERS_CREATE>) =>
    call(IPC_CHANNELS.CUSTOMERS_CREATE, input),

  update: (input: IpcInput<typeof IPC_CHANNELS.CUSTOMERS_UPDATE>) =>
    call(IPC_CHANNELS.CUSTOMERS_UPDATE, input),

  delete: (input: IpcInput<typeof IPC_CHANNELS.CUSTOMERS_DELETE>) =>
    call(IPC_CHANNELS.CUSTOMERS_DELETE, input),

  search: (input: IpcInput<typeof IPC_CHANNELS.CUSTOMERS_SEARCH>) =>
    call(IPC_CHANNELS.CUSTOMERS_SEARCH, input),

  get: (input: IpcInput<typeof IPC_CHANNELS.CUSTOMERS_GET>) =>
    call(IPC_CHANNELS.CUSTOMERS_GET, input),
};

// ============================================================
// products
// ============================================================
export const productsApi = {
  create: (input: IpcInput<typeof IPC_CHANNELS.PRODUCTS_CREATE>) =>
    call(IPC_CHANNELS.PRODUCTS_CREATE, input),

  update: (input: IpcInput<typeof IPC_CHANNELS.PRODUCTS_UPDATE>) =>
    call(IPC_CHANNELS.PRODUCTS_UPDATE, input),

  delete: (input: IpcInput<typeof IPC_CHANNELS.PRODUCTS_DELETE>) =>
    call(IPC_CHANNELS.PRODUCTS_DELETE, input),

  search: (input: IpcInput<typeof IPC_CHANNELS.PRODUCTS_SEARCH>) =>
    call(IPC_CHANNELS.PRODUCTS_SEARCH, input),

  get: (input: IpcInput<typeof IPC_CHANNELS.PRODUCTS_GET>) =>
    call(IPC_CHANNELS.PRODUCTS_GET, input),
};

// ============================================================
// contracts
// ============================================================
export const contractsApi = {
  createItem: (input: IpcInput<typeof IPC_CHANNELS.CONTRACTS_CREATE_ITEM>) =>
    call(IPC_CHANNELS.CONTRACTS_CREATE_ITEM, input),

  getByCustomer: (input: IpcInput<typeof IPC_CHANNELS.CONTRACTS_GET_BY_CUSTOMER>) =>
    call(IPC_CHANNELS.CONTRACTS_GET_BY_CUSTOMER, input),

  get: (input: IpcInput<typeof IPC_CHANNELS.CONTRACTS_GET>) =>
    call(IPC_CHANNELS.CONTRACTS_GET, input),

  getItemsByContract: (input: IpcInput<typeof IPC_CHANNELS.CONTRACT_ITEMS_GET_BY_CONTRACT>) =>
    call(IPC_CHANNELS.CONTRACT_ITEMS_GET_BY_CONTRACT, input),

  deleteItem: (input: IpcInput<typeof IPC_CHANNELS.CONTRACT_ITEMS_DELETE>) =>
    call(IPC_CHANNELS.CONTRACT_ITEMS_DELETE, input),
};

// ============================================================
// debits — الدورة الشهرية
// ============================================================
export const debitsApi = {
  getMonthly: (input: IpcInput<typeof IPC_CHANNELS.DEBITS_GET_MONTHLY>) =>
    call(IPC_CHANNELS.DEBITS_GET_MONTHLY, input),

  exportBalayage: (input: IpcInput<typeof IPC_CHANNELS.DEBITS_EXPORT_BALAYAGE>) =>
    call(IPC_CHANNELS.DEBITS_EXPORT_BALAYAGE, input),

  importRetour: (input: IpcInput<typeof IPC_CHANNELS.DEBITS_IMPORT_RETOUR>) =>
    call(IPC_CHANNELS.DEBITS_IMPORT_RETOUR, input),

  updateStatus: (input: IpcInput<typeof IPC_CHANNELS.DEBITS_UPDATE_STATUS>) =>
    call(IPC_CHANNELS.DEBITS_UPDATE_STATUS, input),
};

// ============================================================
// payments
// ============================================================
export const paymentsApi = {
  create: (input: IpcInput<typeof IPC_CHANNELS.PAYMENTS_CREATE>) =>
    call(IPC_CHANNELS.PAYMENTS_CREATE, input),

  getByCustomer: (input: IpcInput<typeof IPC_CHANNELS.PAYMENTS_GET_BY_CUSTOMER>) =>
    call(IPC_CHANNELS.PAYMENTS_GET_BY_CUSTOMER, input),
};

// ============================================================
// reports
// ============================================================
export const reportsApi = {
  getProfitReport: (input: IpcInput<typeof IPC_CHANNELS.REPORTS_GET_PROFIT_REPORT>) =>
    call(IPC_CHANNELS.REPORTS_GET_PROFIT_REPORT, input),

  getMonthlySummary: (input: IpcInput<typeof IPC_CHANNELS.REPORTS_GET_MONTHLY_SUMMARY>) =>
    call(IPC_CHANNELS.REPORTS_GET_MONTHLY_SUMMARY, input),
};

// ============================================================
// backup
// ============================================================
export const backupApi = {
  create: () => call(IPC_CHANNELS.BACKUP_CREATE, null as never),
  list: () => call(IPC_CHANNELS.BACKUP_LIST, null as never),
  restore: (input: IpcInput<typeof IPC_CHANNELS.BACKUP_RESTORE>) =>
    call(IPC_CHANNELS.BACKUP_RESTORE, input),
};

// ============================================================
// licensing
// ============================================================
export const licensingApi = {
  status: () => callUnwrapped(IPC_CHANNELS.LICENSE_STATUS, null as never),
  activate: (input: IpcInput<typeof IPC_CHANNELS.LICENSE_ACTIVATE>) =>
    callUnwrapped(IPC_CHANNELS.LICENSE_ACTIVATE, input),
};

// ============================================================
// settings
// ============================================================
export const settingsApi = {
  get: (input: IpcInput<typeof IPC_CHANNELS.SETTINGS_GET>) =>
    call(IPC_CHANNELS.SETTINGS_GET, input),

  getAll: () => call(IPC_CHANNELS.SETTINGS_GET_ALL, null as never),

  set: (input: IpcInput<typeof IPC_CHANNELS.SETTINGS_SET>) =>
    call(IPC_CHANNELS.SETTINGS_SET, input),
};

// ============================================================
// print — طباعة نموذج DEMANDE DE PRELEVEMENT
// ============================================================
export const printApi = {
  getPrelevementData: (
    input: IpcInput<typeof IPC_CHANNELS.PRINT_GET_PRELEVEMENT_DATA>
  ) => call(IPC_CHANNELS.PRINT_GET_PRELEVEMENT_DATA, input),
};

// ============================================================
// system
// ============================================================
export const systemApi = {
  getMode: () => callUnwrapped(IPC_CHANNELS.SYSTEM_GET_MODE, null as never),
  getLanguage: () => callUnwrapped(IPC_CHANNELS.SYSTEM_GET_LANGUAGE, null as never),
  setLanguage: (input: IpcInput<typeof IPC_CHANNELS.SYSTEM_SET_LANGUAGE>) =>
    callUnwrapped(IPC_CHANNELS.SYSTEM_SET_LANGUAGE, input),
  getTheme: () => callUnwrapped(IPC_CHANNELS.SYSTEM_GET_THEME, null as never),
  setTheme: (input: IpcInput<typeof IPC_CHANNELS.SYSTEM_SET_THEME>) =>
    callUnwrapped(IPC_CHANNELS.SYSTEM_SET_THEME, input),
};

// ============================================================
// واجهة موحّدة — ipcClient
// ============================================================
// يجمع كل الـ APIs تحت namespace واحد. الاستخدام الموصى به:
//   ipcClient.customers.search({ query: "..." })
//   ipcClient.auth.login({ ... })
export const ipcClient = {
  auth: authApi,
  customers: customersApi,
  products: productsApi,
  contracts: contractsApi,
  debits: debitsApi,
  payments: paymentsApi,
  reports: reportsApi,
  backup: backupApi,
  licensing: licensingApi,
  settings: settingsApi,
  print: printApi,
  system: systemApi,
};

export type IpcClient = typeof ipcClient;
