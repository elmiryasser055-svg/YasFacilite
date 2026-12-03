"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPayment = createPayment;
exports.getPaymentsByCustomer = getPaymentsByCustomer;
// backend/modules/payments/payments.service.ts
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const sync_1 = require("../../lib/sync");
const errors_1 = require("../../middleware/errors");
// توليد رقم إيصال: REC-YYYY-NNNN
function generateReceiptNumber(storeId) {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
    return `REC-${year}-${storeId}-${random}`;
}
async function createPayment(input, session) {
    const db = (0, db_1.getDb)();
    // التحقق من الزبون
    const customer = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, input.customerId), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all()[0];
    if (!customer) {
        throw new errors_1.NotFoundError("الزبون غير موجود.");
    }
    const uuid = (0, sync_1.generateUuid)();
    const receiptNumber = generateReceiptNumber(session.storeId);
    const created = db
        .insert(schema_1.payments)
        .values({
        uuid,
        storeId: session.storeId,
        customerId: input.customerId,
        contractItemId: input.contractItemId ?? null,
        installmentId: input.installmentId ?? null,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        paymentDate: input.paymentDate,
        receiptNumber,
        notes: input.notes ?? null,
        createdBy: session.userId,
        deviceId: session.deviceId ?? null,
    })
        .returning().get();
    (0, sync_1.logChange)({
        tx: db,
        uuid,
        tableName: "payments",
        operation: "insert",
        data: created,
        session,
    });
    return created;
}
async function getPaymentsByCustomer(customerId, session) {
    const db = (0, db_1.getDb)();
    return db
        .select()
        .from(schema_1.payments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.payments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.payments.customerId, customerId), (0, drizzle_orm_1.isNull)(schema_1.payments.deletedAt)))
        .orderBy(schema_1.payments.paymentDate)
        .all();
}
