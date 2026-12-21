export type Role = "owner" | "cashier";

// ============================================================
// حالات العقد / البند
// ============================================================
// stopped = الاقتطاع متوقف — أُوقف اقتطاع العقد برسالة «توقيف عملية
// الإقتطاع» (صفحة الطباعة): أقساطه المعلّقة صارت stopped، الدين باقٍ
// في المتأخرات، لكن العقد لم يعد نشطًا في صفحة العقود.
export type ContractStatus =
  | "active"
  | "completed"
  | "cancelled"
  | "stopped";

// ============================================================
// حالات القسط
// ============================================================
// - pending:        لم يُقتطع بعد
// - deducted:       مقتطع بنجاح
// - rejected:       مرفوض
// - opposition:     معارضة
// - account_closed: حساب مغلق
// - manual_paid:    دفع نقدي بديل
// - stopped:        متوقفة — أُوقف اقتطاعها برسالة «توقيف عملية الإقتطاع»
//                   (صفحة الطباعة): تختفي من دورة الاقتطاع الشهرية ومن
//                   تصدير ETAT BALAYAGE، وتبقى في المتأخرات (الدين باقٍ)
// - split:          أصلي مقسّم — لا يُضبط يدويًا أبدًا؛ يُدار حصريًا عبر
//                   debits:splitInstallment / debits:unsplitInstallment.
//                   يختفي من شاشة الاقتطاعات/التصدير/مطابقة RETOUR (التي
//                   تعالج pending فقط)، ويُستعاد كاملًا عند إلغاء التقسيم.
export type InstallmentStatus =
  | "pending"
  | "deducted"
  | "rejected"
  | "opposition"
  | "account_closed"
  | "manual_paid"
  | "stopped"
  | "split";

// ============================================================
// طرق الدفع (للدفعات النقدية)
// ============================================================
export type PaymentMethod = "cash" | "check" | "transfer" | "other";

// ============================================================
// يوم الاقتطاع — يُشتق من تاريخ أول اقتطاع (ddebut) في كل بند
// (نفس يوم كل شهر، 1-31) — لم يعد 10/30 حصرًا
// ============================================================
export type JourPrel = number;

// ============================================================
// عملية المزامنة (change_log)
// ============================================================
export type SyncOperation = "insert" | "update" | "delete";

// ============================================================
// وضع التشغيل — standalone فقط في v1.0
// ============================================================
export type OperatingMode = "standalone" | "server" | "client";

// ============================================================
// حالة الترخيص (من licensing.controller)
// ============================================================
export type LicenseState =
  | "NOT_ACTIVATED"
  | "ACTIVE"
  | "EXPIRED"
  | "TAMPERED";

export interface LicenseStatusActive {
  state: "ACTIVE";
  clientName: string;
  expiresAt: string;
  daysLeft: number;
}
export interface LicenseStatusExpired {
  state: "EXPIRED";
  clientName: string;
  expiresAt: string;
}
export interface LicenseStatusOther {
  state: "NOT_ACTIVATED" | "TAMPERED";
}
export type LicenseStatus =
  | LicenseStatusActive
  | LicenseStatusExpired
  | LicenseStatusOther;

// ============================================================
// اللغة والثيم
// ============================================================
export type Language = "ar" | "fr";
export type Theme = "light" | "dark";

// ============================================================
// نتيجة IPC — مغلف موحّد لكل استدعاءات backend
// ============================================================
// كل IPC handler ملفوف بـ withErrorHandling يرجع هذا الشكل.
export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

// ============================================================
// استجابة مُقسّمة (paginated) من search endpoints
// ============================================================
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ============================================================
// نتيجة استيراد RETOUR
// ============================================================

// تفاصيل قسط واحد مُحدَّث أثناء الاستيراد — تُعرض في نافذة الملخص:
// جدول «الزبائن الذين تم اقتطاع منهم» + جدول الحالات التي تحتاج متابعة.
export interface RetourImportedCustomer {
  installmentId: number;
  customerName: string;
  customerCcp: string;
  customerCcpKey: string;
  amount: number;
  dueDate: string;
  reference: string;
  status: "deducted" | "account_closed" | "opposition" | "rejected";
  // أجزاء القسط المقسّم — undefined للأقساط العادية
  splitIndex?: number;
  splitTotal?: number;
  // تاريخ المعالجة من ملف RETOUR (dd/mm/yyyy)
  processedDate: string;
}

export interface RetourImportResult {
  matched: number;
  deducted: number;
  accountClosed: number;
  opposition: number;
  rejected: number;
  unmatched: number;
  parseErrors: number;
  // تفاصيل كل قسط مطابق ومُحدَّث — المقتطع منهم وحالات المتابعة معًا
  customers: RetourImportedCustomer[];
}
