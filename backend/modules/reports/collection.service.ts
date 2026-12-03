// backend/reports/collection.service.ts
// ⚠️ طابق مسارَي الاستيراد (db / schema) مع بنية مشروعك.
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { getDb} from "../../../backend/lib/db";
import { installments } from "../../../db/schema";
import type {
  AgingBucket,
  CollectionStats,
  CollectionStatsInput,
  CollectionTrend,
  CollectionTrendInput,
  CollectionTrendPoint,
  CustomerReceivable,
  OutstandingInput,
  OutstandingReport,
  PaginatedResult,
  ReceivablesByCustomerInput,
  RiskCustomer,
  RiskCustomersInput,
} from "./collection.types";

// ============================================================
// دوال تواريخ — ISO محلي (dueDate مخزّن ISO date)
// ============================================================
function todayIso(): string {
  const now = new Date();
  return [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function firstDayOfMonthsAgoIso(months: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - months, 1);
  return [
    String(d.getFullYear()),
    String(d.getMonth() + 1).padStart(2, "0"),
    "01",
  ].join("-");
}

// ============================================================
// إحصائيات تحصيل شهر محدّد
// المطلوب نظريًا = كل أقساط الشهر (عدا split) بكل الحالات
// المحصّل فعليًا = deducted + manual_paid
// ============================================================
export async function getCollectionStats(
  storeId: number,
  input: CollectionStatsInput,
): Promise<CollectionStats> {
  const conditions = [
    eq(installments.storeId, storeId),
    eq(installments.dueMonth, input.month),
    eq(installments.dueYear, input.year),
    ne(installments.status, "split"), // أصل القسط المقسّم لا يُحسب مرتين
    isNull(installments.deletedAt),
  ];
  if (input.jourPrel) conditions.push(eq(installments.jourPrel, input.jourPrel));

  const rows = await getDb()
    .select({
      status: installments.status,
      count: sql<number>`count(*)`.mapWith(Number),
      amount: sql<number>`coalesce(sum(${installments.amount}), 0)`.mapWith(Number),
    })
    .from(installments)
    .where(and(...conditions))
    .groupBy(installments.status);

  const countOf = (s: string) => rows.find((r) => r.status === s)?.count ?? 0;
  const amountOf = (s: string) => rows.find((r) => r.status === s)?.amount ?? 0;

  const totalDue = rows.reduce((sum, r) => sum + r.amount, 0);
  const collectedAmount = amountOf("deducted") + amountOf("manual_paid");

  return {
    totalDue,
    collectedAmount,
    collectionRate:
      totalDue > 0 ? Math.round((collectedAmount / totalDue) * 1000) / 10 : 0,
    counts: {
      deducted: countOf("deducted"),
      rejected: countOf("rejected"),
      opposition: countOf("opposition"),
      accountClosed: countOf("account_closed"),
      manualPaid: countOf("manual_paid"),
      pending: countOf("pending"),
    },
    amounts: {
      rejected: amountOf("rejected"),
      opposition: amountOf("opposition"),
      accountClosed: amountOf("account_closed"),
      pending: amountOf("pending"),
      manualPaid: amountOf("manual_paid"),
    },
  };
}

// ============================================================
// اتجاه 12 شهرًا — مستحق مقابل محصّل مقابل محجوب
// المستحق يشمل الأقساط المخططة لشهور لم تحن بعد (يظهر كمخطط سنوي)
// ============================================================
export async function getCollectionTrend(
  storeId: number,
  input: CollectionTrendInput,
): Promise<CollectionTrend> {
  const conditions = [
    eq(installments.storeId, storeId),
    eq(installments.dueYear, input.year),
    ne(installments.status, "split"),
    isNull(installments.deletedAt),
  ];
  if (input.jourPrel) conditions.push(eq(installments.jourPrel, input.jourPrel));

  const rows = await getDb()
    .select({
      month: installments.dueMonth,
      due: sql<number>`coalesce(sum(${installments.amount}), 0)`.mapWith(Number),
      collected: sql<number>`coalesce(sum(case when ${installments.status} in ('deducted', 'manual_paid') then ${installments.amount} else 0 end), 0)`.mapWith(Number),
      blocked: sql<number>`coalesce(sum(case when ${installments.status} in ('rejected', 'opposition', 'account_closed') then ${installments.amount} else 0 end), 0)`.mapWith(Number),
    })
    .from(installments)
    .where(and(...conditions))
    .groupBy(installments.dueMonth)
    .orderBy(asc(installments.dueMonth));

  const byMonth = new Map(rows.map((r) => [r.month, r]));
  const points: CollectionTrendPoint[] = Array.from({ length: 12 }, (_, i) => {
    const row = byMonth.get(i + 1);
    return {
      month: i + 1,
      due: row?.due ?? 0,
      collected: row?.collected ?? 0,
      blocked: row?.blocked ?? 0,
    };
  });

  return {
    points,
    totalDue: points.reduce((s, p) => s + p.due, 0),
    totalCollected: points.reduce((s, p) => s + p.collected, 0),
  };
}

// ============================================================
// المتأخرات حتى تاريخ معين + أعمار الديون (1-30 / 31-60 / 61-90 / +90)
// يعتمد على SQLite julianday — مناسب لأن dueDate بصيغة ISO
// ============================================================
export async function getOutstanding(
  storeId: number,
  input: OutstandingInput,
): Promise<OutstandingReport> {
  const asOf = input.asOf ?? todayIso();

  const daysLate = sql<number>`cast(julianday(${asOf}) - julianday(${installments.dueDate}) as integer)`;
  const bucketExpr = sql<string>`case
    when ${daysLate} <= 30 then '1-30'
    when ${daysLate} <= 60 then '31-60'
    when ${daysLate} <= 90 then '61-90'
    else '90+'
  end`;

  // المتأخر = محجوب (فشل اقتطاع) + فائت (pending تجاوزه الزمن دون معالجة)
  const outstandingWhere = and(
    eq(installments.storeId, storeId),
    lt(installments.dueDate, asOf),
    inArray(installments.status, ["pending", "rejected", "opposition", "account_closed"]),
    isNull(installments.deletedAt),
  );
  const blockedWhere = and(
    eq(installments.storeId, storeId),
    lt(installments.dueDate, asOf),
    inArray(installments.status, ["rejected", "opposition", "account_closed"]),
    isNull(installments.deletedAt),
  );
  const missedWhere = and(
    eq(installments.storeId, storeId),
    lt(installments.dueDate, asOf),
    eq(installments.status, "pending"),
    isNull(installments.deletedAt),
  );
  const upcomingWhere = and(
    eq(installments.storeId, storeId),
    gte(installments.dueDate, asOf),
    eq(installments.status, "pending"),
    isNull(installments.deletedAt),
  );

  const aggregate = async (where: SQL | undefined) => {
    const [row] = await getDb()
      .select({
        count: sql<number>`count(*)`.mapWith(Number),
        amount: sql<number>`coalesce(sum(${installments.amount}), 0)`.mapWith(Number),
      })
      .from(installments)
      .where(where);
    return row ?? { count: 0, amount: 0 };
  };

  const [blocked, missed, upcoming, agingRows, combinedRows] = await Promise.all([
    aggregate(blockedWhere),
    aggregate(missedWhere),
    aggregate(upcomingWhere),
    getDb()
      .select({
        bucket: bucketExpr,
        count: sql<number>`count(*)`.mapWith(Number),
        amount: sql<number>`coalesce(sum(${installments.amount}), 0)`.mapWith(Number),
      })
      .from(installments)
      .where(outstandingWhere)
      .groupBy(bucketExpr),
    getDb()
      .select({ oldest: sql<string | null>`min(${installments.dueDate})` })
      .from(installments)
      .where(outstandingWhere),
  ]);

  const order = ["1-30", "31-60", "61-90", "90+"] as const;
  const aging: AgingBucket[] = order.map((b) => {
    const row = agingRows.find((r) => r.bucket === b);
    return { bucket: b, count: row?.count ?? 0, amount: row?.amount ?? 0 };
  });

  return {
    totalOutstanding: blocked.amount + missed.amount,
    blockedAmount: blocked.amount,
    blockedCount: blocked.count,
    missedAmount: missed.amount,
    missedCount: missed.count,
    upcomingAmount: upcoming.amount,
    upcomingCount: upcoming.count,
    aging,
    oldestDueDate: combinedRows[0]?.oldest ?? null,
  };
}

// ============================================================
// المتأخرات مجمّعة حسب الزبون — مرتبة تنازليًا بالمبلغ، مقسّمة صفحات
// ============================================================
export async function getReceivablesByCustomer(
  storeId: number,
  input: ReceivablesByCustomerInput,
): Promise<PaginatedResult<CustomerReceivable>> {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 20));
  const asOf = todayIso();
  
  const baseWhere = and(
    eq(installments.storeId, storeId),
    lt(installments.dueDate, asOf),
    inArray(installments.status, ["pending", "rejected", "opposition", "account_closed"]),
    isNull(installments.deletedAt),
  );

  const rows = await getDb()
    .select({
      customerId: installments.customerId,
      customerName: installments.customerNameSnapshot,
      ccp: installments.customerCcpSnapshot,
      ccpKey: installments.customerCcpKeySnapshot,
      totalCount: sql<number>`count(*)`.mapWith(Number),
      totalAmount: sql<number>`coalesce(sum(${installments.amount}), 0)`.mapWith(Number),
      rejectedCount: sql<number>`coalesce(sum(case when ${installments.status} = 'rejected' then 1 else 0 end), 0)`.mapWith(Number),
      oppositionCount: sql<number>`coalesce(sum(case when ${installments.status} = 'opposition' then 1 else 0 end), 0)`.mapWith(Number),
      accountClosedCount: sql<number>`coalesce(sum(case when ${installments.status} = 'account_closed' then 1 else 0 end), 0)`.mapWith(Number),
      missedCount: sql<number>`coalesce(sum(case when ${installments.status} = 'pending' then 1 else 0 end), 0)`.mapWith(Number),
      oldestDueDate: sql<string | null>`min(${installments.dueDate})`,
    })
    .from(installments)
    .where(baseWhere)
    .groupBy(
      installments.customerId,
      installments.customerNameSnapshot,
      installments.customerCcpSnapshot,
      installments.customerCcpKeySnapshot,
    )
    .orderBy(desc(sql`coalesce(sum(${installments.amount}), 0)`))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  // عدد الزبائن المختلفين (subquery على التجميع)
  const countSub = getDb()
    .select({ customerId: installments.customerId })
    .from(installments)
    .where(baseWhere)
    .groupBy(installments.customerId)
    .as("receivable_customers");
  const [totals] = await getDb()
    .select({ total: sql<number>`count(*)`.mapWith(Number) })
    .from(countSub);

  const items: CustomerReceivable[] = rows.map((r) => ({
    ...r,
    worstSeverity:
      r.accountClosedCount > 0
        ? "account_closed"
        : r.oppositionCount > 0
          ? "opposition"
          : r.rejectedCount > 0
            ? "rejected"
            : "missed",
  }));

  return {
    items,
    total: totals.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totals.total / pageSize)),
  };
}

// ============================================================
// زبائن الخطر — لديهم أعطاب خلال آخر N أشهر (حسب تاريخ الاستحقاق)
// ============================================================
export async function getRiskCustomers(
  storeId: number,
  input: RiskCustomersInput,
): Promise<RiskCustomer[]> {
  const months = Math.min(24, Math.max(1, input.months ?? 3));
  const since = firstDayOfMonthsAgoIso(months);

  const rows = await getDb()
    .select({
      customerId: installments.customerId,
      customerName: installments.customerNameSnapshot,
      ccp: installments.customerCcpSnapshot,
      ccpKey: installments.customerCcpKeySnapshot,
      rejectedCount: sql<number>`coalesce(sum(case when ${installments.status} = 'rejected' then 1 else 0 end), 0)`.mapWith(Number),
      oppositionCount: sql<number>`coalesce(sum(case when ${installments.status} = 'opposition' then 1 else 0 end), 0)`.mapWith(Number),
      accountClosedCount: sql<number>`coalesce(sum(case when ${installments.status} = 'account_closed' then 1 else 0 end), 0)`.mapWith(Number),
      blockedAmount: sql<number>`coalesce(sum(case when ${installments.status} in ('rejected', 'opposition', 'account_closed') then ${installments.amount} else 0 end), 0)`.mapWith(Number),
      firstIncidentDate: sql<string | null>`min(${installments.dueDate})`,
      lastIncidentDate: sql<string | null>`max(${installments.dueDate})`,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, storeId),
        gte(installments.dueDate, since),
        inArray(installments.status, ["rejected", "opposition", "account_closed"]),
        isNull(installments.deletedAt),
      ),
    )
    .groupBy(
      installments.customerId,
      installments.customerNameSnapshot,
      installments.customerCcpSnapshot,
      installments.customerCcpKeySnapshot,
    );

  // الأشد خطورة أولًا: حساب مغلق > معارضة > مرفوض > المبلغ
  return rows.sort(
    (a, b) =>
      b.accountClosedCount - a.accountClosedCount ||
      b.oppositionCount - a.oppositionCount ||
      b.rejectedCount - a.rejectedCount ||
      b.blockedAmount - a.blockedAmount,
  );
}