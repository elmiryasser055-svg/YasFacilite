// backend/modules/reports/reports.service.ts
import { eq, and, isNull, sql, count, sum } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { contractItems, installments } from "../../../db/schema";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { withValidation } from "../../middleware/ipcValidate";
import { z } from "zod";
import type { Session } from "../../lib/auth";

const profitReportSchema = z.object({
  year: z.number().int().min(2020).max(2099),
});

const monthlySummarySchema = z.object({
  month: z.number().int().min(1).max(12),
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

export async function getMonthlySummary(
  month: number,
  year: number,
  session: Session
) {
  const db = getDb();
  const whereClause = and(
    eq(installments.storeId, session.storeId),
    eq(installments.dueMonth, month),
    eq(installments.dueYear, year)
  );

  const rows = db
    .select({
      status: installments.status,
      amount: installments.amount,
    })
    .from(installments)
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

