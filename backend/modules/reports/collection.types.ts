// backend/modules/reports/collection.types.ts
// أنواع وحدة تقارير التحصيل — مرآة لما أُضيف إلى types/ipc.ts
// في الـ frontend.
//
// بعد تنظيف الكود المكرر الميت بقي فقط ما تستهلكه
// getReceivablesByCustomer؛ أنواع القنوات الميتة السابقة
// (CollectionStats / CollectionTrend / Outstanding / RiskCustomer)
// حُذفت مع خدماتها — المرجع الآن reports.service.ts.

// --- المدخلات ---
export interface ReceivablesByCustomerInput {
  page?: number;
  pageSize?: number;
}

// --- المخرجات ---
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

// استجابة مقسّمة — إن كان لديك نوع Paginated مشترك في المشروع
// استورده بدل هذا التعريف (البنية متطابقة فلا يتأثر الـ frontend).
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
