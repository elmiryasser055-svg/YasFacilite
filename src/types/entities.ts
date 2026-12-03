
import type {
  Role,
  ContractStatus,
  InstallmentStatus,
  PaymentMethod,
  JourPrel,
  SyncOperation,
  OperatingMode,
} from "./enums";

// ============================================================
// النظام — System Entities
// ============================================================

export interface Store {
  id: number;
  uuid: string;
  name: string;
  ccp: string;            // 10 digits with leading zeros
  ccpKey: string;         // e.g., "74"
  address: string | null;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
}

export interface User {
  id: number;
  uuid: string;
  storeId: number;
  username: string;
  passwordHash: string;        // bcrypt — لا يُرسل للـ frontend فعليًا
  fullName: string;
  role: Role;
  permissions: string | null;  // JSON array
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

export interface Device {
  id: number;
  uuid: string;
  storeId: number;
  name: string;
  machineIdHash: string;      // SHA-256
  isActive: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface AppSetting {
  key: string;
  value: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: number;
  storeId: number;
  userId: number | null;
  action: string;             // e.g., "contract.create"
  entityType: string;         // e.g., "contract"
  entityId: number | null;
  details: string | null;     // JSON
  createdAt: string;
}

export interface LicenseRow {
  id: number;
  licenseKey: string;
  clientId: string;
  clientName: string;
  activatedAt: string;
  expiresAt: string;
  lastSeenAt: string;
}

// ============================================================
// الأعمال — Business Entities
// ============================================================

export interface Customer {
  id: number;
  uuid: string;
  storeId: number;
  firstName: string;
  lastName: string;
  ccp: string;                // 10 digits with leading zeros
  ccpKey: string;
  ccpNormalized: string;      // without leading zeros, for search
  phone: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

export interface Product {
  id: number;
  uuid: string;
  storeId: number;
  name: string;
  description: string | null;
  costPrice: number | null;        // مخفي عن الـ cashier افتراضيًا
  suggestedPrice: number | null;
  category: string | null;
  serialNumber: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

// فئة الاقتطاع — لكل فئة اسم وحساب CCP خاص
// يستقبل اقتطاعات بنودها. يوم الاقتطاع (مشتق من ddebut، 1-31) ليس
// للفئة — تواريخ الأقساط تتبع تاريخ أول اقتطاع للبند.
// الفئات تُسجل من التسجيل الأولي أو الإعدادات وتُجلب في الواجهة
// من قاعدة البيانات. وصل DEMANDE DE PRELEVEMENT لبند له فئة
// يُوجَّه لحساب الفئة (ccpAccount/ccpKey) بدل حساب المحل.
export interface Category {
  id: number;
  uuid: string;
  storeId: number;
  name: string;               // e.g., "فئة الوكيل" — حر بدون ارتباط بيوم
  ccpAccount: string;         // 10 digits with leading zeros
  ccpKey: string;             // e.g., "74"
  notes: string | null;
  isActive: boolean;          // الموقوفة تختفي من البنود الجديدة فقط
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

export interface Contract {
  id: number;
  uuid: string;
  storeId: number;
  customerId: number;
  year: number;                   // e.g., 2026
  sequence: number;               // e.g., 90 → FP260090...
  status: ContractStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

export interface ContractItem {
  id: number;
  uuid: string;
  storeId: number;
  contractId: number;
  productId: number | null;
  // فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه الوصل.
  // null = بند قديم (قبل الهجرة) أو بند على حساب المحل.
  categoryId: number | null;
  // Snapshots (قيم وقت البيع)
  productNameSnapshot: string;
  productCostPriceSnapshot: number | null;
  sellingPrice: number;
  // خطة الأقساط
  amount: number;                 // مبلغ القسط الشهري
  nbrEcheance: number;
  jourPrel: JourPrel;             // يوم الاقتطاع — مشتق من ddebut (1-31)
  ddebut: string;                 // ISO date
  dfin: string;                   // ISO date (مشتق — كما في db/schema.ts)
  // المرجع
  reference: string;              // FP + YY + NNNN + suffix
  suffix: number;
  // الحالة
  status: ContractStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

export interface Installment {
  id: number;
  uuid: string;
  storeId: number;
  contractItemId: number;
  contractId: number;
  customerId: number;
  // Snapshots
  customerCcpSnapshot: string;
  customerCcpKeySnapshot: string;
  customerNameSnapshot: string;
  amount: number;
  reference: string;
  jourPrel: JourPrel;             // يوم الاقتطاع — مشتق من ddebut (1-31)
  sortOrder: number;              // 1-based
  // تاريخ الاستحقاق
  dueDate: string;                // ISO date
  dueMonth: number;               // 1-12
  dueYear: number;
  // الحالة
  status: InstallmentStatus;
  // بيانات RETOUR
  posteReference: string | null;
  processedAt: string | null;
  processedDate: string | null;
  // المزامنة
  createdAt: string;
  updatedAt: string;
  version: number;
  deviceId: number | null;
  // التقسيم — تُملأ فقط في أجزاء التقسيم (القسط العادي: كلها null،
  // والأصل المقسّم نفسه يبقى null مع status="split")
  splitParentId: number | null;   // معرّف القسط الأصلي
  splitIndex: number | null;      // ترتيب الجزء (1-based)
  splitTotal: number | null;      // عدد الأجزاء الكلي (لشارة "جزء i/N")
}

export interface Payment {
  id: number;
  uuid: string;
  storeId: number;
  customerId: number;
  contractItemId: number | null;
  installmentId: number | null;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;            // ISO date
  receiptNumber: string;
  notes: string | null;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  deviceId: number | null;
}

// ============================================================
// نظام المراجع
// ============================================================

export interface ReferenceSequence {
  id: number;
  storeId: number;
  year: number;
  nextSequence: number;
  updatedAt: string;
}

export interface ReferenceAllocation {
  id: number;
  storeId: number;
  deviceId: number;
  year: number;
  rangeStart: number;
  rangeEnd: number;
  nextSequence: number;
  allocatedAt: string;
  exhaustedAt: string | null;
}

// ============================================================
// المزامنة — change_log
// ============================================================

export interface ChangeLogEntry {
  id: number;
  uuid: string;
  tableName: string;
  operation: SyncOperation;
  data: string | null;            // JSON
  storeId: number;
  deviceId: number | null;
  syncedAt: string | null;
  createdAt: string;
}