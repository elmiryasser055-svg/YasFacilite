"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.riskCustomersInputSchema = exports.receivablesByCustomerInputSchema = exports.outstandingInputSchema = exports.collectionTrendInputSchema = exports.collectionStatsInputSchema = void 0;
// backend/reports/collection.schema.ts
const zod_1 = require("zod");
exports.collectionStatsInputSchema = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
    year: zod_1.z.number().int().min(2000).max(2100),
    jourPrel: zod_1.z.union([zod_1.z.literal(10), zod_1.z.literal(30)]).optional(),
});
exports.collectionTrendInputSchema = zod_1.z.object({
    year: zod_1.z.number().int().min(2000).max(2100),
    jourPrel: zod_1.z.union([zod_1.z.literal(10), zod_1.z.literal(30)]).optional(),
});
exports.outstandingInputSchema = zod_1.z.object({
    asOf: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
exports.receivablesByCustomerInputSchema = zod_1.z.object({
    page: zod_1.z.number().int().min(1).optional(),
    pageSize: zod_1.z.number().int().min(1).max(100).optional(),
});
exports.riskCustomersInputSchema = zod_1.z.object({
    months: zod_1.z.number().int().min(1).max(24).optional(),
});
