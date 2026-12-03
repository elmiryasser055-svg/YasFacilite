"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTopCustomersController = exports.getTopProductsController = exports.getRiskCustomersController = exports.getOutstandingController = exports.getYearTrendController = exports.getMonthlySummaryController = exports.getProfitReportController = void 0;
exports.getProfitReport = getProfitReport;
exports.getMonthlySummary = getMonthlySummary;
exports.getYearTrend = getYearTrend;
exports.getOutstandingReport = getOutstandingReport;
exports.getRiskCustomers = getRiskCustomers;
exports.getTopProducts = getTopProducts;
exports.getTopCustomers = getTopCustomers;
const drizzle_orm_1 = require("drizzle-orm");
const date_fns_1 = require("date-fns");
const zod_1 = require("zod");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcValidate_1 = require("../../middleware/ipcValidate");
const dateUtils_1 = require("../../lib/dateUtils");
// ============================================================
// Helpers
// ============================================================
const COLLECTED_STATUSES = ["deducted", "manual_paid"];
function isCollected(status) {
    return COLLECTED_STATUSES.includes(status);
}
function rate(collected, due) {
    return due > 0 ? (collected / due) * 100 : 0;
}
function sumBy(rows, pick) {
    return rows.reduce((s, r) => s + pick(r), 0);
}
function hasCostView(session) {
    return session.role === "owner" || session.permissions.includes("reports.costView");
}
// ============================================================
// getProfitReport — تقرير الأرباح السنوي (سلوك أصلي محفوظ)
// ============================================================
// ملاحظة: الفلترة على createdAt (تاريخ إنشاء سجل البند). الأدق تجاريًا
// ddebut (تاريخ أول اقتطاع) — إن أردتم التبديل، غيّروا sql strftime إلى
// contractItems.ddebut (ISO date يبدأ بالسنة مباشرةً):
//   sql`substr(${contractItems.ddebut}, 1, 4) = ${yearStr}`
const profitReportSchema = zod_1.z.object({
    year: zod_1.z.number().int().min(2020).max(2099),
});
async function getProfitReport(year, session) {
    const db = (0, db_1.getDb)();
    const yearStr = String(year);
    const items = db
        .select({
        productName: schema_1.contractItems.productNameSnapshot,
        sellingPrice: schema_1.contractItems.sellingPrice,
        costPrice: schema_1.contractItems.productCostPriceSnapshot,
        profit: (0, drizzle_orm_1.sql) `${schema_1.contractItems.sellingPrice} - COALESCE(${schema_1.contractItems.productCostPriceSnapshot}, 0)`,
        date: schema_1.contractItems.createdAt,
    })
        .from(schema_1.contractItems)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt), (0, drizzle_orm_1.sql) `strftime('%Y', ${schema_1.contractItems.createdAt}) = ${yearStr}`))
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
const monthlySummarySchema = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
    year: zod_1.z.number().int().min(2020).max(2099),
});
async function getMonthlySummary(month, year, session) {
    const db = (0, db_1.getDb)();
    const rows = db
        .select({
        status: schema_1.installments.status,
        amount: schema_1.installments.amount,
        jourPrel: schema_1.installments.jourPrel,
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, month), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, year), (0, drizzle_orm_1.ne)(schema_1.installments.status, "split")))
        .all();
    const amountOf = (st) => sumBy(rows.filter((r) => r.status === st), (r) => r.amount);
    const countOf = (st) => rows.filter((r) => r.status === st).length;
    const totalDue = sumBy(rows, (r) => r.amount);
    const collected = sumBy(rows.filter((r) => isCollected(r.status)), (r) => r.amount);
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
        const col = sumBy(jr.filter((r) => isCollected(r.status)), (r) => r.amount);
        return {
            jourPrel: jp,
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
const yearTrendSchema = zod_1.z.object({
    year: zod_1.z.number().int().min(2020).max(2099),
});
async function getYearTrend(year, session) {
    const db = (0, db_1.getDb)();
    const rows = db
        .select({
        dueMonth: schema_1.installments.dueMonth,
        status: schema_1.installments.status,
        amount: schema_1.installments.amount,
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, year), (0, drizzle_orm_1.ne)(schema_1.installments.status, "split")))
        .all();
    const months = Array.from({ length: 12 }, (_, i) => {
        const m = i + 1;
        const mr = rows.filter((r) => r.dueMonth === m);
        const due = sumBy(mr, (r) => r.amount);
        const col = sumBy(mr.filter((r) => isCollected(r.status)), (r) => r.amount);
        const pend = sumBy(mr.filter((r) => r.status === "pending"), (r) => r.amount);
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
async function getOutstandingReport(session) {
    const db = (0, db_1.getDb)();
    const todayIso = (0, dateUtils_1.toIso)(new Date());
    const now = new Date();
    const nowMonth = now.getMonth() + 1;
    const nowYear = now.getFullYear();
    // منتصف ليل اليوم المحلي — لتفادي انزياح UTC في حساب أيام التأخير
    const todayMs = new Date(`${todayIso}T00:00:00`).getTime();
    const rows = db
        .select({
        amount: schema_1.installments.amount,
        dueDate: schema_1.installments.dueDate,
        dueMonth: schema_1.installments.dueMonth,
        dueYear: schema_1.installments.dueYear,
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.status, "pending")))
        .all();
    const overdue = rows.filter((r) => r.dueDate < todayIso);
    const dueThisMonth = rows.filter((r) => r.dueMonth === nowMonth && r.dueYear === nowYear);
    const upcoming = rows.filter((r) => r.dueDate >= todayIso);
    const buckets = [
        { bucket: "1-30", min: 1, max: 30 },
        { bucket: "31-60", min: 31, max: 60 },
        { bucket: "61-90", min: 61, max: 90 },
        { bucket: "90+", min: 91, max: Number.POSITIVE_INFINITY },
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
const riskCustomersSchema = zod_1.z.object({
    months: zod_1.z.number().int().min(1).max(24).default(3),
    limit: zod_1.z.number().int().min(1).max(100).default(50),
});
async function getRiskCustomers(months, limit, session) {
    const db = (0, db_1.getDb)();
    const cutoff = (0, dateUtils_1.toIso)((0, date_fns_1.subMonths)(new Date(), months));
    const rows = db
        .select({
        customerId: schema_1.installments.customerId,
        name: schema_1.installments.customerNameSnapshot,
        ccp: schema_1.installments.customerCcpSnapshot,
        status: schema_1.installments.status,
        amount: schema_1.installments.amount,
        processedDate: schema_1.installments.processedDate,
        dueDate: schema_1.installments.dueDate,
    })
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.inArray)(schema_1.installments.status, [
        "rejected",
        "opposition",
        "account_closed",
    ]), (0, drizzle_orm_1.gte)(schema_1.installments.dueDate, cutoff)))
        .all();
    const grouped = new Map();
    for (const r of rows) {
        const g = grouped.get(r.customerId) ??
            {
                customerId: r.customerId,
                name: r.name,
                ccp: r.ccp,
                rejectedCount: 0,
                oppositionCount: 0,
                accountClosedCount: 0,
                totalAmount: 0,
                lastIssueDate: null,
            };
        if (r.status === "rejected")
            g.rejectedCount++;
        else if (r.status === "opposition")
            g.oppositionCount++;
        else if (r.status === "account_closed")
            g.accountClosedCount++;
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
const topSchema = zod_1.z.object({
    year: zod_1.z.number().int().min(2020).max(2099),
    limit: zod_1.z.number().int().min(1).max(50).default(10),
});
async function getTopProducts(year, limit, session, includeCost) {
    const db = (0, db_1.getDb)();
    const yearStr = String(year);
    const rows = db
        .select({
        productName: schema_1.contractItems.productNameSnapshot,
        itemsCount: (0, drizzle_orm_1.count)(),
        totalSelling: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.contractItems.sellingPrice}), 0)`,
        totalCost: (0, drizzle_orm_1.sql) `SUM(${schema_1.contractItems.productCostPriceSnapshot})`,
    })
        .from(schema_1.contractItems)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt), (0, drizzle_orm_1.sql) `strftime('%Y', ${schema_1.contractItems.createdAt}) = ${yearStr}`))
        .groupBy(schema_1.contractItems.productNameSnapshot)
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
async function getTopCustomers(year, limit, session) {
    const db = (0, db_1.getDb)();
    const yearStr = String(year);
    const rows = db
        .select({
        customerId: schema_1.contracts.customerId,
        itemsCount: (0, drizzle_orm_1.count)(),
        totalSelling: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.contractItems.sellingPrice}), 0)`,
    })
        .from(schema_1.contractItems)
        .innerJoin(schema_1.contracts, (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.contractId, schema_1.contracts.id), (0, drizzle_orm_1.eq)(schema_1.contracts.storeId, session.storeId)))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt), (0, drizzle_orm_1.sql) `strftime('%Y', ${schema_1.contractItems.createdAt}) = ${yearStr}`))
        .groupBy(schema_1.contracts.customerId)
        .all();
    const ids = rows.map((r) => r.customerId);
    const customerRows = ids.length > 0
        ? db
            .select({
            id: schema_1.customers.id,
            firstName: schema_1.customers.firstName,
            lastName: schema_1.customers.lastName,
            ccp: schema_1.customers.ccp,
        })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.inArray)(schema_1.customers.id, ids))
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
exports.getProfitReportController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("reports.profitView", async (input, session) => (0, ipcValidate_1.withValidation)(profitReportSchema, (validInput) => getProfitReport(validInput.year, session))(input)));
exports.getMonthlySummaryController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(monthlySummarySchema, (validInput) => getMonthlySummary(validInput.month, validInput.year, session))(input));
exports.getYearTrendController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(yearTrendSchema, (validInput) => getYearTrend(validInput.year, session))(input));
// المتأخرات — بلا مدخلات
exports.getOutstandingController = (0, ipcAuthGuard_1.requireAuth)(async (_input, session) => getOutstandingReport(session));
exports.getRiskCustomersController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(riskCustomersSchema, (validInput) => getRiskCustomers(validInput.months, validInput.limit, session))(input));
exports.getTopProductsController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(topSchema, (validInput) => getTopProducts(validInput.year, validInput.limit, session, hasCostView(session)))(input));
exports.getTopCustomersController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(topSchema, (validInput) => getTopCustomers(validInput.year, validInput.limit, session))(input));
