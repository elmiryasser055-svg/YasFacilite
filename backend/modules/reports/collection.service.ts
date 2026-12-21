// backend/modules/reports/collection.service.ts
// وحدة تقارير التحصيل — بعد تنظيف الكود المكرر الميت.
//
// كانت هنا سابقًا أربع خدمات ميتة أو مكررة حُذفت لتوحيد مصدر الحقيقة:
//   - getCollectionStats + getCollectionTrend: قناتان مسجلتان (IPC) لم
//     تستدعِهما الواجهة يومًا، ووظيفتهما مكررة مع getMonthlySummary /
//     getYearTrend في reports.service.ts بفروق دلالية (استبعاد deletedAt
//     مثلاً) كانت ستُنتج أرقامًا متضاربة لو استُدعيتا لاحقًا.
//   - getOutstanding + getRiskCustomers: مكررتان مع نظيرتيهما في
//     reports.service.ts وغير مسجلتين في أي قناة IPC.
// المتبقي هنا: ما تستهلكه الواجهة فعليًا فقط (المتأخرات حسب الزبون).

import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "../../../backend/lib/db";
import { installments } from "../../../db/schema";
import type {
  CustomerReceivable,
  PaginatedResult,
  ReceivablesByCustomerInput,
} from "./collection.types";

// ============================================================
// تواريخ — ISO محلي (dueDate مخزّن ISO date)
// ============================================================
function todayIso(): string {
  const now = new Date();
  return [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

// ============================================================
// المتأخرات مجمّعة حسب الزبون — مرتبة تنازليًا بالمبلغ، مقسّمة صفحات
// ============================================================
// تعريف «المتأخر» هنا هو المرجع الموحّد الذي حاذى نفسه إليه
// getOutstandingReport و getDelinquentCustomers في reports.service.ts:
// كل قسط غير محصّل (pending / rejected / opposition / account_closed /
// stopped) فات تاريخ استحقاقه — بلا أقساط محذوفة ولا split.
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
    // stopped مُدرجة: توقيف الاقتطاع لا يلغي الدين — يبقى في المتأخرات
    inArray(installments.status, ["pending", "rejected", "opposition", "account_closed", "stopped"]),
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
