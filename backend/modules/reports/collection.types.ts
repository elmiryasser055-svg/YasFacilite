// backend/reports/collection.types.ts
// أنواع وحدة تقارير التحصيل والمتأخرات — مرآة لما أُضيف إلى types/ipc.ts
// في الـ frontend.

// --- المدخلات ---
export interface CollectionStatsInput {
  month: number;
  year: number;
  jourPrel?: 10 | 30;
}
export interface CollectionTrendInput {
  year: number;
  jourPrel?: 10 | 30;
}
export interface OutstandingInput {
  asOf?: string;
}
export interface ReceivablesByCustomerInput {
  page?: number;
  pageSize?: number;
}
export interface RiskCustomersInput {
  months?: number;
}

// --- المخرجات ---
export interface CollectionStats {
  totalDue: number;
  collectedAmount: number;
  collectionRate: number;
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
  month: number;
  due: number;
  collected: number;
  blocked: number;
}
export interface CollectionTrend {
  points: CollectionTrendPoint[];
  totalDue: number;
  totalCollected: number;
}

export type AgingBucketKey = "1-30" | "31-60" | "61-90" | "90+";
export interface AgingBucket {
  bucket: AgingBucketKey;
  count: number;
  amount: number;
}
export interface OutstandingReport {
  totalOutstanding: number;
  blockedAmount: number;
  blockedCount: number;
  missedAmount: number;
  missedCount: number;
  upcomingAmount: number;
  upcomingCount: number;
  aging: AgingBucket[];
  oldestDueDate: string | null;
}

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

export interface RiskCustomer {
  customerId: number;
  customerName: string;
  ccp: string;
  ccpKey: string;
  rejectedCount: number;
  oppositionCount: number;
  accountClosedCount: number;
  blockedAmount: number;
  firstIncidentDate: string | null;
  lastIncidentDate: string | null;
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