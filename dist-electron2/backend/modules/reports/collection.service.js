"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCollectionStats = getCollectionStats;
exports.getCollectionTrend = getCollectionTrend;
exports.getOutstanding = getOutstanding;
exports.getReceivablesByCustomer = getReceivablesByCustomer;
exports.getRiskCustomers = getRiskCustomers;
// backend/reports/collection.service.ts
// ⚠️ طابق مسارَي الاستيراد (db / schema) مع بنية مشروعك.
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../../backend/lib/db");
const schema_1 = require("../../../db/schema");
// ============================================================
// دوال تواريخ — ISO محلي (dueDate مخزّن ISO date)
// ============================================================
function todayIso() {
    const now = new Date();
    return [
        String(now.getFullYear()),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
    ].join("-");
}
function firstDayOfMonthsAgoIso(months) {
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
async function getCollectionStats(storeId, input) {
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId),
        (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, input.month),
        (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, input.year),
        (0, drizzle_orm_1.ne)(schema_1.installments.status, "split"), // أصل القسط المقسّم لا يُحسب مرتين
        (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt),
    ];
    if (input.jourPrel)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.installments.jourPrel, input.jourPrel));
    const rows = await (0, db_1.getDb)()
        .select({
        status: schema_1.installments.status,
        count: (0, drizzle_orm_1.sql) `count(*)`.mapWith(Number),
        amount: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`.mapWith(Number),
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)(...conditions))
        .groupBy(schema_1.installments.status);
    const countOf = (s) => rows.find((r) => r.status === s)?.count ?? 0;
    const amountOf = (s) => rows.find((r) => r.status === s)?.amount ?? 0;
    const totalDue = rows.reduce((sum, r) => sum + r.amount, 0);
    const collectedAmount = amountOf("deducted") + amountOf("manual_paid");
    return {
        totalDue,
        collectedAmount,
        collectionRate: totalDue > 0 ? Math.round((collectedAmount / totalDue) * 1000) / 10 : 0,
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
async function getCollectionTrend(storeId, input) {
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId),
        (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, input.year),
        (0, drizzle_orm_1.ne)(schema_1.installments.status, "split"),
        (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt),
    ];
    if (input.jourPrel)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.installments.jourPrel, input.jourPrel));
    const rows = await (0, db_1.getDb)()
        .select({
        month: schema_1.installments.dueMonth,
        due: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`.mapWith(Number),
        collected: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} in ('deducted', 'manual_paid') then ${schema_1.installments.amount} else 0 end), 0)`.mapWith(Number),
        blocked: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} in ('rejected', 'opposition', 'account_closed') then ${schema_1.installments.amount} else 0 end), 0)`.mapWith(Number),
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)(...conditions))
        .groupBy(schema_1.installments.dueMonth)
        .orderBy((0, drizzle_orm_1.asc)(schema_1.installments.dueMonth));
    const byMonth = new Map(rows.map((r) => [r.month, r]));
    const points = Array.from({ length: 12 }, (_, i) => {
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
async function getOutstanding(storeId, input) {
    const asOf = input.asOf ?? todayIso();
    const daysLate = (0, drizzle_orm_1.sql) `cast(julianday(${asOf}) - julianday(${schema_1.installments.dueDate}) as integer)`;
    const bucketExpr = (0, drizzle_orm_1.sql) `case
    when ${daysLate} <= 30 then '1-30'
    when ${daysLate} <= 60 then '31-60'
    when ${daysLate} <= 90 then '61-90'
    else '90+'
  end`;
    // المتأخر = محجوب (فشل اقتطاع) + فائت (pending تجاوزه الزمن دون معالجة)
    const outstandingWhere = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.lt)(schema_1.installments.dueDate, asOf), (0, drizzle_orm_1.inArray)(schema_1.installments.status, ["pending", "rejected", "opposition", "account_closed"]), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt));
    const blockedWhere = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.lt)(schema_1.installments.dueDate, asOf), (0, drizzle_orm_1.inArray)(schema_1.installments.status, ["rejected", "opposition", "account_closed"]), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt));
    const missedWhere = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.lt)(schema_1.installments.dueDate, asOf), (0, drizzle_orm_1.eq)(schema_1.installments.status, "pending"), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt));
    const upcomingWhere = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.gte)(schema_1.installments.dueDate, asOf), (0, drizzle_orm_1.eq)(schema_1.installments.status, "pending"), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt));
    const aggregate = async (where) => {
        const [row] = await (0, db_1.getDb)()
            .select({
            count: (0, drizzle_orm_1.sql) `count(*)`.mapWith(Number),
            amount: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`.mapWith(Number),
        })
            .from(schema_1.installments)
            .where(where);
        return row ?? { count: 0, amount: 0 };
    };
    const [blocked, missed, upcoming, agingRows, combinedRows] = await Promise.all([
        aggregate(blockedWhere),
        aggregate(missedWhere),
        aggregate(upcomingWhere),
        (0, db_1.getDb)()
            .select({
            bucket: bucketExpr,
            count: (0, drizzle_orm_1.sql) `count(*)`.mapWith(Number),
            amount: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`.mapWith(Number),
        })
            .from(schema_1.installments)
            .where(outstandingWhere)
            .groupBy(bucketExpr),
        (0, db_1.getDb)()
            .select({ oldest: (0, drizzle_orm_1.sql) `min(${schema_1.installments.dueDate})` })
            .from(schema_1.installments)
            .where(outstandingWhere),
    ]);
    const order = ["1-30", "31-60", "61-90", "90+"];
    const aging = order.map((b) => {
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
async function getReceivablesByCustomer(storeId, input) {
    const page = Math.max(1, input.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 20));
    const asOf = todayIso();
    const baseWhere = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.lt)(schema_1.installments.dueDate, asOf), (0, drizzle_orm_1.inArray)(schema_1.installments.status, ["pending", "rejected", "opposition", "account_closed"]), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt));
    const rows = await (0, db_1.getDb)()
        .select({
        customerId: schema_1.installments.customerId,
        customerName: schema_1.installments.customerNameSnapshot,
        ccp: schema_1.installments.customerCcpSnapshot,
        ccpKey: schema_1.installments.customerCcpKeySnapshot,
        totalCount: (0, drizzle_orm_1.sql) `count(*)`.mapWith(Number),
        totalAmount: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`.mapWith(Number),
        rejectedCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'rejected' then 1 else 0 end), 0)`.mapWith(Number),
        oppositionCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'opposition' then 1 else 0 end), 0)`.mapWith(Number),
        accountClosedCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'account_closed' then 1 else 0 end), 0)`.mapWith(Number),
        missedCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'pending' then 1 else 0 end), 0)`.mapWith(Number),
        oldestDueDate: (0, drizzle_orm_1.sql) `min(${schema_1.installments.dueDate})`,
    })
        .from(schema_1.installments)
        .where(baseWhere)
        .groupBy(schema_1.installments.customerId, schema_1.installments.customerNameSnapshot, schema_1.installments.customerCcpSnapshot, schema_1.installments.customerCcpKeySnapshot)
        .orderBy((0, drizzle_orm_1.desc)((0, drizzle_orm_1.sql) `coalesce(sum(${schema_1.installments.amount}), 0)`))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
    // عدد الزبائن المختلفين (subquery على التجميع)
    const countSub = (0, db_1.getDb)()
        .select({ customerId: schema_1.installments.customerId })
        .from(schema_1.installments)
        .where(baseWhere)
        .groupBy(schema_1.installments.customerId)
        .as("receivable_customers");
    const [totals] = await (0, db_1.getDb)()
        .select({ total: (0, drizzle_orm_1.sql) `count(*)`.mapWith(Number) })
        .from(countSub);
    const items = rows.map((r) => ({
        ...r,
        worstSeverity: r.accountClosedCount > 0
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
async function getRiskCustomers(storeId, input) {
    const months = Math.min(24, Math.max(1, input.months ?? 3));
    const since = firstDayOfMonthsAgoIso(months);
    const rows = await (0, db_1.getDb)()
        .select({
        customerId: schema_1.installments.customerId,
        customerName: schema_1.installments.customerNameSnapshot,
        ccp: schema_1.installments.customerCcpSnapshot,
        ccpKey: schema_1.installments.customerCcpKeySnapshot,
        rejectedCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'rejected' then 1 else 0 end), 0)`.mapWith(Number),
        oppositionCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'opposition' then 1 else 0 end), 0)`.mapWith(Number),
        accountClosedCount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} = 'account_closed' then 1 else 0 end), 0)`.mapWith(Number),
        blockedAmount: (0, drizzle_orm_1.sql) `coalesce(sum(case when ${schema_1.installments.status} in ('rejected', 'opposition', 'account_closed') then ${schema_1.installments.amount} else 0 end), 0)`.mapWith(Number),
        firstIncidentDate: (0, drizzle_orm_1.sql) `min(${schema_1.installments.dueDate})`,
        lastIncidentDate: (0, drizzle_orm_1.sql) `max(${schema_1.installments.dueDate})`,
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, storeId), (0, drizzle_orm_1.gte)(schema_1.installments.dueDate, since), (0, drizzle_orm_1.inArray)(schema_1.installments.status, ["rejected", "opposition", "account_closed"]), (0, drizzle_orm_1.isNull)(schema_1.installments.deletedAt)))
        .groupBy(schema_1.installments.customerId, schema_1.installments.customerNameSnapshot, schema_1.installments.customerCcpSnapshot, schema_1.installments.customerCcpKeySnapshot);
    // الأشد خطورة أولًا: حساب مغلق > معارضة > مرفوض > المبلغ
    return rows.sort((a, b) => b.accountClosedCount - a.accountClosedCount ||
        b.oppositionCount - a.oppositionCount ||
        b.rejectedCount - a.rejectedCount ||
        b.blockedAmount - a.blockedAmount);
}
