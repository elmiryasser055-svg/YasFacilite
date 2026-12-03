"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCollectionStats = getCollectionStats;
exports.getCollectionTrend = getCollectionTrend;
exports.getOutstanding = getOutstanding;
exports.getReceivablesByCustomer = getReceivablesByCustomer;
exports.getRiskCustomers = getRiskCustomers;
// backend/reports/collection.controller.ts
const collection_schema_1 = require("./collection.schema");
// في collection.controller.ts — استبدل سطر الاستيراد من service بهذا:
const collectionService = __importStar(require("./collection.service"));
// ⚠️ نقطة التكييف الوحيدة في هذا الملف:
// استبدل جسم هذه الدالة بطريقة جلب storeId من الجلسة المصرّح بها
// — انسخ السطر المستخدم في reports.controller.ts الحالي لديك
// (داخل getProfitReport أو getMonthlySummary) وضعه هنا.
function getStoreId() {
    throw new Error("collection.controller: اربط getStoreId بنظام الجلسات لديك");
}
async function getCollectionStats(input) {
    const parsed = collection_schema_1.collectionStatsInputSchema.parse(input);
    return collectionService.getCollectionStats(getStoreId(), parsed);
}
async function getCollectionTrend(input) {
    const parsed = collection_schema_1.collectionTrendInputSchema.parse(input);
    return collectionService.getCollectionTrend(getStoreId(), parsed);
}
async function getOutstanding(input) {
    const parsed = collection_schema_1.outstandingInputSchema.parse(input);
    return collectionService.getOutstanding(getStoreId(), parsed);
}
async function getReceivablesByCustomer(input) {
    const parsed = collection_schema_1.receivablesByCustomerInputSchema.parse(input);
    return collectionService.getReceivablesByCustomer(getStoreId(), parsed);
}
async function getRiskCustomers(input) {
    const parsed = collection_schema_1.riskCustomersInputSchema.parse(input);
    return collectionService.getRiskCustomers(getStoreId(), parsed);
}
