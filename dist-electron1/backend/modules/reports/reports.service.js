"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMonthlySummaryController = exports.getProfitReportController = void 0;
exports.getProfitReport = getProfitReport;
exports.getMonthlySummary = getMonthlySummary;
// backend/modules/reports/reports.service.ts
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const ipcAuthorize_1 = require("../../middleware/ipcAuthorize");
const ipcAuthGuard_1 = require("../../middleware/ipcAuthGuard");
const ipcValidate_1 = require("../../middleware/ipcValidate");
const zod_1 = require("zod");
const profitReportSchema = zod_1.z.object({
    year: zod_1.z.number().int().min(2020).max(2099),
});
const monthlySummarySchema = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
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
async function getMonthlySummary(month, year, session) {
    const db = (0, db_1.getDb)();
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, month), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, year));
    const rows = db
        .select({
        status: schema_1.installments.status,
        amount: schema_1.installments.amount,
    })
        .from(schema_1.installments)
        .where(whereClause)
        .all();
    const totalDeducted = rows
        .filter((r) => r.status === "deducted")
        .reduce((s, r) => s + r.amount, 0);
    const totalRejected = rows.filter((r) => r.status === "rejected").length;
    const totalPending = rows.filter((r) => r.status === "pending").length;
    const totalAmount = rows.reduce((s, r) => s + r.amount, 0);
    return { totalDeducted, totalRejected, totalPending, totalAmount };
}
// Controller wrappers
exports.getProfitReportController = (0, ipcAuthGuard_1.requireAuth)((0, ipcAuthorize_1.requirePermission)("reports.profitView", async (input, session) => (0, ipcValidate_1.withValidation)(profitReportSchema, (validInput) => getProfitReport(validInput.year, session))(input)));
exports.getMonthlySummaryController = (0, ipcAuthGuard_1.requireAuth)(async (input, session) => (0, ipcValidate_1.withValidation)(monthlySummarySchema, (validInput) => getMonthlySummary(validInput.month, validInput.year, session))(input));
