"use strict";
// backend/modules/contracts/contracts.service.ts
// منطق العقود والبنود وتوليد الأقساط.
// هذا هو قلب النظام: إنشاء عقد → بند → N قسط في transaction واحدة.
Object.defineProperty(exports, "__esModule", { value: true });
exports.createContractItem = createContractItem;
exports.getContractsByCustomer = getContractsByCustomer;
exports.getContractById = getContractById;
exports.getItemsByContract = getItemsByContract;
exports.deleteContractItem = deleteContractItem;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const sync_1 = require("../../lib/sync");
const dateUtils_1 = require("../../lib/dateUtils");
const errors_1 = require("../../middleware/errors");
// ============================================================
// createContractItem — القلب: عقد + بند + أقساط في transaction
// ============================================================
async function createContractItem(input, session) {
    const db = (0, db_1.getDb)();
    return db.transaction((tx) => {
        // 1. التحقق من الزبون
        const customer = tx
            .select()
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, input.customerId), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
            .limit(1)
            .all()[0];
        if (!customer) {
            throw new errors_1.NotFoundError("الزبون غير موجود.");
        }
        // 2. التحقق من المنتج
        const product = tx
            .select()
            .from(schema_1.products)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, input.productId), (0, drizzle_orm_1.eq)(schema_1.products.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.products.deletedAt)))
            .limit(1)
            .all()[0];
        if (!product) {
            throw new errors_1.NotFoundError("المنتج غير موجود.");
        }
        // 3. قراءة المحل (للـ snapshots)
        const store = tx
            .select()
            .from(schema_1.stores)
            .where((0, drizzle_orm_1.eq)(schema_1.stores.id, session.storeId))
            .limit(1)
            .all()[0];
        // 4. تحليل تاريخ البداية
        const ddebutDate = (0, dateUtils_1.fromIso)(input.ddebut);
        const year = ddebutDate.getFullYear();
        // 5. إيجاد أو إنشاء عقد للزبون في هذه السنة
        let contract = tx
            .select()
            .from(schema_1.contracts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contracts.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.contracts.customerId, input.customerId), (0, drizzle_orm_1.eq)(schema_1.contracts.year, year), (0, drizzle_orm_1.eq)(schema_1.contracts.status, "active"), (0, drizzle_orm_1.isNull)(schema_1.contracts.deletedAt)))
            .limit(1)
            .all()[0];
        if (!contract) {
            // إنشاء عقد جديد — خذ تسلسل جديد
            const contractUuid = (0, sync_1.generateUuid)();
            // قراءة أو إنشاء reference_sequences
            let refSeq = tx
                .select()
                .from(schema_1.referenceSequences)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.referenceSequences.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.referenceSequences.year, year)))
                .limit(1)
                .all()[0];
            if (!refSeq) {
                refSeq = tx
                    .insert(schema_1.referenceSequences)
                    .values({
                    storeId: session.storeId,
                    year,
                    nextSequence: 1,
                })
                    .returning().get();
            }
            const sequence = refSeq.nextSequence;
            tx.update(schema_1.referenceSequences)
                .set({ nextSequence: sequence + 1 })
                .where((0, drizzle_orm_1.eq)(schema_1.referenceSequences.id, refSeq.id))
                .run();
            contract = tx
                .insert(schema_1.contracts)
                .values({
                uuid: contractUuid,
                storeId: session.storeId,
                customerId: input.customerId,
                year,
                sequence,
                status: "active",
                notes: input.notes ?? null,
                deviceId: session.deviceId ?? null,
            })
                .returning().get();
            (0, sync_1.logChange)({
                tx,
                uuid: contractUuid,
                tableName: "contracts",
                operation: "insert",
                data: contract,
                session,
            });
        }
        // 6. حساب اللاحقة (suffix) للبند الجديد
        const existingItems = tx
            .select()
            .from(schema_1.contractItems)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.contractId, contract.id), (0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt)))
            .all();
        const suffix = existingItems.length + 1;
        // 7. توليد المرجع: FP + YY + NNNN + suffix
        const yy = String(year).slice(-2);
        const seqStr = String(contract.sequence).padStart(4, "0");
        const reference = `FP${yy}${seqStr}${suffix}`;
        // التحقق من عدم تكرار المرجع
        const dupRef = tx
            .select()
            .from(schema_1.contractItems)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.contractItems.reference, reference)))
            .limit(1)
            .all();
        if (dupRef.length > 0) {
            throw new errors_1.BusinessRuleError(`المرجع ${reference} موجود بالفعل. تأكد من تسلسل المراجع.`);
        }
        // 8. حساب DFin
        const dfin = (0, dateUtils_1.computeDFin)(ddebutDate, input.nbrEcheance, input.jourPrel);
        // 9. إنشاء البند
        const itemUuid = (0, sync_1.generateUuid)();
        const item = tx
            .insert(schema_1.contractItems)
            .values({
            uuid: itemUuid,
            storeId: session.storeId,
            contractId: contract.id,
            productId: input.productId,
            productNameSnapshot: product.name,
            productCostPriceSnapshot: product.costPrice ?? null,
            sellingPrice: input.sellingPrice,
            amount: input.amount,
            nbrEcheance: input.nbrEcheance,
            jourPrel: input.jourPrel,
            ddebut: (0, dateUtils_1.toIso)(ddebutDate),
            dfin,
            reference,
            suffix,
            status: "active",
            deviceId: session.deviceId ?? null,
        })
            .returning().get();
        (0, sync_1.logChange)({
            tx,
            uuid: itemUuid,
            tableName: "contract_items",
            operation: "insert",
            data: item,
            session,
        });
        // 10. توليد الأقساط (N قسط)
        const dueDates = (0, dateUtils_1.generateDueDates)(ddebutDate, input.nbrEcheance, input.jourPrel);
        // Snapshots للأقساط
        const customerNameSnapshot = `${customer.lastName} ${customer.firstName}`;
        const customerCcpSnapshot = customer.ccp;
        const customerCcpKeySnapshot = customer.ccpKey;
        for (let i = 0; i < dueDates.length; i++) {
            const dueDate = dueDates[i];
            const { month, year: dueYear } = (0, dateUtils_1.getMonthYear)(dueDate);
            const instUuid = (0, sync_1.generateUuid)();
            const inst = tx
                .insert(schema_1.installments)
                .values({
                uuid: instUuid,
                storeId: session.storeId,
                contractItemId: item.id,
                contractId: contract.id,
                customerId: input.customerId,
                customerCcpSnapshot,
                customerCcpKeySnapshot,
                customerNameSnapshot,
                amount: input.amount,
                reference,
                jourPrel: input.jourPrel,
                sortOrder: i + 1,
                dueDate: (0, dateUtils_1.toIso)(dueDate),
                dueMonth: month,
                dueYear: dueYear,
                status: "pending",
                deviceId: session.deviceId ?? null,
            })
                .returning().get();
            (0, sync_1.logChange)({
                tx,
                uuid: instUuid,
                tableName: "installments",
                operation: "insert",
                data: inst,
                session,
            });
        }
        return item;
    });
}
// ============================================================
// getByCustomer — كل عقود زبون
// ============================================================
async function getContractsByCustomer(customerId, session) {
    const db = (0, db_1.getDb)();
    return db
        .select()
        .from(schema_1.contracts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contracts.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.contracts.customerId, customerId), (0, drizzle_orm_1.isNull)(schema_1.contracts.deletedAt)))
        .orderBy(schema_1.contracts.year)
        .all();
}
// ============================================================
// getContractById
// ============================================================
async function getContractById(id, session) {
    const db = (0, db_1.getDb)();
    const contract = db
        .select()
        .from(schema_1.contracts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contracts.id, id), (0, drizzle_orm_1.eq)(schema_1.contracts.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contracts.deletedAt)))
        .limit(1)
        .all()[0];
    if (!contract) {
        throw new errors_1.NotFoundError("العقد غير موجود.");
    }
    return contract;
}
// ============================================================
// getItemsByContract — بنود عقد
// ============================================================
async function getItemsByContract(contractId, session) {
    const db = (0, db_1.getDb)();
    return db
        .select()
        .from(schema_1.contractItems)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.contractItems.contractId, contractId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt)))
        .orderBy(schema_1.contractItems.suffix)
        .all();
}
// ============================================================
// deleteContractItem (soft) — حذف بند مع أقساطه (cascade)
// ============================================================
async function deleteContractItem(id, session) {
    const db = (0, db_1.getDb)();
    const existing = db
        .select()
        .from(schema_1.contractItems)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.id, id), (0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt)))
        .limit(1)
        .all()[0];
    if (!existing) {
        throw new errors_1.NotFoundError("البند غير موجود.");
    }
    db.update(schema_1.contractItems)
        .set({
        deletedAt: new Date().toISOString(),
        status: "cancelled",
        updatedAt: new Date().toISOString(),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.contractItems.id, id))
        .run();
    // الأقساط تُحذف بـ cascade (hard delete من schema)
    (0, sync_1.logChange)({
        tx: db,
        uuid: existing.uuid,
        tableName: "contract_items",
        operation: "delete",
        data: null,
        session,
    });
    return { success: true };
}
