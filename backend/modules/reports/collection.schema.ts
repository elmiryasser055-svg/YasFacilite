// backend/reports/collection.schema.ts
import { z } from "zod";

export const collectionStatsInputSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  jourPrel: z.union([z.literal(10), z.literal(30)]).optional(),
});

export const collectionTrendInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  jourPrel: z.union([z.literal(10), z.literal(30)]).optional(),
});

export const outstandingInputSchema = z.object({
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const receivablesByCustomerInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
});

export const riskCustomersInputSchema = z.object({
  months: z.number().int().min(1).max(24).optional(),
});