
import { eq, and, isNull, ne, inArray, gte, sql, count } from "drizzle-orm";
import { subMonths } from "date-fns";
import { z } from "zod";
import { getDb } from "../../lib/db";
import {
  contractItems,
  installments,
  contracts,
  customers,
} from "../../../db/schema";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { withValidation } from "../../middleware/ipcValidate";
import { toIso } from "../../lib/dateUtils";
import type { Session } from "../../lib/auth";

// ============================================================
// Helpers
// ============================================================

const COLLECTED_STATUSES = ["deducted", "manual_paid"];

function isCollected(status: string): boolean {
  return COLLECTED_STATUSES.includes(status);
}

function rate(collected: number, due: number): number {
  return due > 0 ? (collected / due) * 100 : 0;
}

function sumBy<T>(rows: T[], pick: (r: T) => number): number {
  return rows.reduce((s, r) => s + pick(r), 0);
}

function hasCostView(session: Session): boolean {
  return session.role === "owner" || session.permissions.includes("reports.costView");
}

// ============================================================
// getProfitReport — تقرير الأرباح السنوي (سلوك أصلي محفوظ)
// ============================================================
// ملاحظة: الفلترة على createdAt (تاريخ إنشاء سجل البند). الأدق تجاريًا
// ddebut (تاريخ أول اقتطاع) — إن أردتم التبديل، غيّروا sql strftime إلى
// contractItems.ddebut (ISO date يبدأ بالسنة مباشرةً):
//   sql`substr(${contractItems.ddebut}, 1, 4) = ${yearStr}`

const profitReportSchema = z.object({
  year: z.number().int().min(2020).max(2099),
});

export async function getProfitReport(year: number, session: Session) {
  const db = getDb();
  const yearStr = String(year);

  const items = db
    .select({
      productName: contractItems.productNameSnapshot,
      sellingPrice: contractItems.sellingPrice,
      costPrice: contractItems.productCostPriceSnapshot,
      profit: sql<number>`${contractItems.sellingPrice} - COALESCE(${contractItems.productCostPriceSnapshot}, 0)`,
      date: contractItems.createdAt,
    })
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .all();

  const totalRevenue = items.reduce((sum, i) => sum + i.sellingPrice, 0);
  const totalCost = items.reduce((sum, i) => sum + (i.costPrice ?? 0), 0);
  const totalProfit = totalRevenue - totalCost;

  return { totalRevenue, totalCost, totalProfit, items };
}

// ============================================================
// getMonthlySummary — ملخص التحصيل الشهري (موسّع)
// ============================================================
// تغييرات عن النسخة السابقة (انظر README قبل الدمج):
//   1) استبعاد status="split" — كان يكرّر مبالغ الأقساط المقسّمة.
//   2) totalRejected أصبح مبلغًا (كان عددًا) — العدد الآن rejectedCount.
//   3) إضافة: totalDue / collected / collectionRate / statuses[] /
//      jourPrelBreakdown (J10 و J30 منفصلين).

const monthlySummarySchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
});

export async function getMonthlySummary(
  month: number,
  year: number,
  session: Session
) {
  const db = getDb();

  const rows = db
    .select({
      status: installments.status,
      amount: installments.amount,
      jourPrel: installments.jourPrel,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.dueMonth, month),
        eq(installments.dueYear, year),
        ne(installments.status, "split")
      )
    )
    .all();

  const amountOf = (st: string) =>
    sumBy(
      rows.filter((r) => r.status === st),
      (r) => r.amount
    );
  const countOf = (st: string) => rows.filter((r) => r.status === st).length;

  const totalDue = sumBy(rows, (r) => r.amount);
  const collected = sumBy(
    rows.filter((r) => isCollected(r.status)),
    (r) => r.amount
  );

  // تفصيل الحالات — للقائمة والرسم في الصفحة (الترتيب النهائي في الواجهة)
  const statusKeys = [
    "pending",
    "deducted",
    "manual_paid",
    "rejected",
    "opposition",
    "account_closed",
  ];
  const statuses = statusKeys.map((st) => ({
    status: st,
    count: countOf(st),
    amount: amountOf(st),
  }));

  // تفصيل فئة الاقتطاع — يكشف إن كانت فئة (J10/J30) أضعف من الأخرى
  const jourPrelBreakdown = [10, 30]
    .map((jp) => {
      const jr = rows.filter((r) => r.jourPrel === jp);
      const due = sumBy(jr, (r) => r.amount);
      const col = sumBy(
        jr.filter((r) => isCollected(r.status)),
        (r) => r.amount
      );
      return {
        jourPrel: jp as 10 | 30,
        totalDue: due,
        collected: col,
        collectionRate: rate(col, due),
        count: jr.length,
      };
    })
    .filter((b) => b.count > 0);

  return {
    totalDue,
    collected,
    collectionRate: rate(collected, totalDue),
    totalDeducted: amountOf("deducted"),
    manualPaid: amountOf("manual_paid"),
    totalRejected: amountOf("rejected"), // مبلغ — العدد في rejectedCount
    rejectedCount: countOf("rejected"),
    opposition: amountOf("opposition"),
    accountClosed: amountOf("account_closed"),
    pending: amountOf("pending"),
    pendingCount: countOf("pending"),
    totalCount: rows.length,
    totalAmount: totalDue, // توافقًا مع الواجهة القديمة
    statuses,
    jourPrelBreakdown,
  };
}

// ============================================================
// getYearTrend — اتجاه 12 شهرًا: مستحق مقابل محصّل
// ============================================================
// الغرض: كشف فورًا أي شهر ضعف فيه التحصيل، ومقارنة الدورة عبر السنة.
// الأشهر بلا أقساط تُعاد بأصفار حتى يبقى الرسم مستمرًا 1..12.

const yearTrendSchema = z.object({
  year: z.number().int().min(2020).max(2099),
});

export async function getYearTrend(year: number, session: Session) {
  const db = getDb();

  const rows = db
    .select({
      dueMonth: installments.dueMonth,
      status: installments.status,
      amount: installments.amount,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.dueYear, year),
        ne(installments.status, "split")
      )
    )
    .all();

  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const mr = rows.filter((r) => r.dueMonth === m);
    const due = sumBy(mr, (r) => r.amount);
    const col = sumBy(
      mr.filter((r) => isCollected(r.status)),
      (r) => r.amount
    );
    const pend = sumBy(
      mr.filter((r) => r.status === "pending"),
      (r) => r.amount
    );
    return {
      month: m,
      totalDue: due,
      collected: col,
      pending: pend,
      collectionRate: rate(col, due),
    };
  });

  return { year, months };
}

// ============================================================
// getOutstandingReport — المتأخرات وأعمارها
// ============================================================
// المستحقات المعلّقة (pending) مقسمة إلى:
//   - overdue: فات تاريخ استحقاقها (المتأخرات الحقيقية)
//   - dueThisMonth: مستحق هذا الشهر (لم يُقتطع بعد — طبيعي قبل يوم الاقتطاع)
//   - upcoming: قادم (أشهر لاحقة)
// أعمار المتأخرات: 1-30 / 31-60 / 61-90 / +90 يومًا من تاريخ الاستحقاق.
// المقارنة نصية على ISO (yyyy-mm-dd) — التخزين بهذه الصيغة فالترتيب صحيح.

export async function getOutstandingReport(session: Session) {
  const db = getDb();
  const todayIso = toIso(new Date());
  const now = new Date();
  const nowMonth = now.getMonth() + 1;
  const nowYear = now.getFullYear();
  // منتصف ليل اليوم المحلي — لتفادي انزياح UTC في حساب أيام التأخير
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();

  const rows = db
    .select({
      amount: installments.amount,
      dueDate: installments.dueDate,
      dueMonth: installments.dueMonth,
      dueYear: installments.dueYear,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.status, "pending")
      )
    )
    .all();

  const overdue = rows.filter((r) => r.dueDate < todayIso);
  const dueThisMonth = rows.filter(
    (r) => r.dueMonth === nowMonth && r.dueYear === nowYear
  );
  const upcoming = rows.filter((r) => r.dueDate >= todayIso);

  const buckets = [
    { bucket: "1-30" as const, min: 1, max: 30 },
    { bucket: "31-60" as const, min: 31, max: 60 },
    { bucket: "61-90" as const, min: 61, max: 90 },
    { bucket: "90+" as const, min: 91, max: Number.POSITIVE_INFINITY },
  ];

  const aging = buckets.map((b) => {
    const br = overdue.filter((r) => {
      const dueMs = new Date(`${r.dueDate}T00:00:00`).getTime();
      const daysLate = Math.floor((todayMs - dueMs) / (24 * 60 * 60 * 1000));
      return daysLate >= b.min && daysLate <= b.max;
    });
    return {
      bucket: b.bucket,
      count: br.length,
      amount: sumBy(br, (r) => r.amount),
    };
  });

  return {
    overdueAmount: sumBy(overdue, (r) => r.amount),
    overdueCount: overdue.length,
    dueThisMonthAmount: sumBy(dueThisMonth, (r) => r.amount),
    dueThisMonthCount: dueThisMonth.length,
    upcomingAmount: sumBy(upcoming, (r) => r.amount),
    upcomingCount: upcoming.length,
    aging,
  };
}

// ============================================================
// getRiskCustomers — زبائن الخطر
// ============================================================
// زبائن تكرر لديهم rejected / opposition / account_closed خلال آخر N أشهر.
// المطابقة من installments مباشرةً عبر snapshots (customerNameSnapshot /
// customerCcpSnapshot) — بلا JOIN تقيل، وزبون محذوف يبقى ظاهرًا في التقرير.
// الترتيب حسب إجمالي مبالغ المشاكل تنازليًا.

const riskCustomersSchema = z.object({
  months: z.number().int().min(1).max(24).default(3),
  limit: z.number().int().min(1).max(100).default(50),
});

export async function getRiskCustomers(
  months: number,
  limit: number,
  session: Session
) {
  const db = getDb();
  const cutoff = toIso(subMonths(new Date(), months));

  const rows = db
    .select({
      customerId: installments.customerId,
      name: installments.customerNameSnapshot,
      ccp: installments.customerCcpSnapshot,
      status: installments.status,
      amount: installments.amount,
      processedDate: installments.processedDate,
      dueDate: installments.dueDate,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        inArray(installments.status, [
          "rejected",
          "opposition",
          "account_closed",
        ]),
        gte(installments.dueDate, cutoff)
      )
    )
    .all();

  interface RiskAgg {
    customerId: number;
    name: string;
    ccp: string;
    rejectedCount: number;
    oppositionCount: number;
    accountClosedCount: number;
    totalAmount: number;
    lastIssueDate: string | null;
  }

  const grouped = new Map<number, RiskAgg>();
  for (const r of rows) {
    const g =
      grouped.get(r.customerId) ??
      ({
        customerId: r.customerId,
        name: r.name,
        ccp: r.ccp,
        rejectedCount: 0,
        oppositionCount: 0,
        accountClosedCount: 0,
        totalAmount: 0,
        lastIssueDate: null,
      } as RiskAgg);

    if (r.status === "rejected") g.rejectedCount++;
    else if (r.status === "opposition") g.oppositionCount++;
    else if (r.status === "account_closed") g.accountClosedCount++;

    g.totalAmount += r.amount;
    // تاريخ المشكلة الأحدث: تاريخ RETOUR إن توفر، وإلا تاريخ الاستحقاق
    const issueDate = r.processedDate ?? r.dueDate;
    if (issueDate && (!g.lastIssueDate || issueDate > g.lastIssueDate)) {
      g.lastIssueDate = issueDate;
    }

    grouped.set(r.customerId, g);
  }

  const items = Array.from(grouped.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, limit);

  return { months, items };
}

// ============================================================
// getTopProducts — الأجهزة الأكثر مبيعًا
// ============================================================
// تجميع contract_items حسب productNameSnapshot للسنة المحددة.
// totalCost/totalProfit تُعاد null لمن لا يملك reports.costView —
// حتى لو استدعى القناة يدويًا من الـ console، البيانات لا تصل أصلًا.

const topSchema = z.object({
  year: z.number().int().min(2020).max(2099),
  limit: z.number().int().min(1).max(50).default(10),
});

export async function getTopProducts(
  year: number,
  limit: number,
  session: Session,
  includeCost: boolean
) {
  const db = getDb();
  const yearStr = String(year);

  const rows = db
    .select({
      productName: contractItems.productNameSnapshot,
      itemsCount: count(),
      totalSelling: sql<number>`COALESCE(SUM(${contractItems.sellingPrice}), 0)`,
      totalCost: sql<number | null>`SUM(${contractItems.productCostPriceSnapshot})`,
    })
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .groupBy(contractItems.productNameSnapshot)
    .all();

  const items = rows
    .map((r) => ({
      rank: 0,
      productName: r.productName,
      itemsCount: r.itemsCount,
      totalSelling: r.totalSelling ?? 0,
      totalCost: includeCost ? r.totalCost ?? null : null,
      totalProfit: includeCost
        ? (r.totalSelling ?? 0) - (r.totalCost ?? 0)
        : null,
    }))
    .sort((a, b) => b.totalSelling - a.totalSelling)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  return { year, items };
}

// ============================================================
// getTopCustomers — الزبائن الأكثر شراءً
// ============================================================
// contract_items لا يحمل customerId — الربط عبر contracts.
// اسم الزبون يُقرأ من جدول customers (إن حُذف نعرض #id بدل فشل التقرير).

export async function getTopCustomers(
  year: number,
  limit: number,
  session: Session
) {
  const db = getDb();
  const yearStr = String(year);

  const rows = db
    .select({
      customerId: contracts.customerId,
      itemsCount: count(),
      totalSelling: sql<number>`COALESCE(SUM(${contractItems.sellingPrice}), 0)`,
    })
    .from(contractItems)
    .innerJoin(
      contracts,
      and(
        eq(contractItems.contractId, contracts.id),
        eq(contracts.storeId, session.storeId)
      )
    )
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .groupBy(contracts.customerId)
    .all();

  const ids = rows.map((r) => r.customerId);
  const customerRows =
    ids.length > 0
      ? db
          .select({
            id: customers.id,
            firstName: customers.firstName,
            lastName: customers.lastName,
            ccp: customers.ccp,
          })
          .from(customers)
          .where(inArray(customers.id, ids))
          .all()
      : [];
  const byId = new Map(customerRows.map((c) => [c.id, c]));

  const items = rows
    .map((r) => {
      const c = byId.get(r.customerId);
      return {
        rank: 0,
        customerId: r.customerId,
        name: c ? `${c.lastName} ${c.firstName}` : `#${r.customerId}`,
        ccp: c?.ccp ?? "",
        itemsCount: r.itemsCount,
        totalSelling: r.totalSelling ?? 0,
      };
    })
    .sort((a, b) => b.totalSelling - a.totalSelling)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  return { year, items };
}

// ============================================================
// Controllers — تركيب سلسلة الـ middleware (نفس نمط باقي الموديولات)
// ============================================================

export const getProfitReportController = requireAuth(
  requirePermission("reports.profitView", async (input: any, session: any) =>
    withValidation(profitReportSchema, (validInput) =>
      getProfitReport(validInput.year, session)
    )(input)
  )
);

export const getMonthlySummaryController = requireAuth(async (input: any, session: any) =>
  withValidation(monthlySummarySchema, (validInput) =>
    getMonthlySummary(validInput.month, validInput.year, session)
  )(input)
);

export const getYearTrendController = requireAuth(async (input: any, session: any) =>
  withValidation(yearTrendSchema, (validInput) =>
    getYearTrend(validInput.year, session)
  )(input)
);

// المتأخرات — بلا مدخلات
export const getOutstandingController = requireAuth(
  async (_input: unknown, session: Session) => getOutstandingReport(session)
);

export const getRiskCustomersController = requireAuth(async (input: any, session: any) =>
  withValidation(riskCustomersSchema, (validInput) =>
    getRiskCustomers(validInput.months, validInput.limit, session)
  )(input)
);

export const getTopProductsController = requireAuth(async (input: any, session: any) =>
  withValidation(topSchema, (validInput) =>
    getTopProducts(validInput.year, validInput.limit, session, hasCostView(session))
  )(input)
);

export const getTopCustomersController = requireAuth(async (input: any, session: any) =>
  withValidation(topSchema, (validInput) =>
    getTopCustomers(validInput.year, validInput.limit, session)
  )(input)
);