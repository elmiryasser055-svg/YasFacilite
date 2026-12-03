"use strict";
// backend/modules/customers/customers.service.ts
// منطق إدارة الزبائن + وصول DB عبر Drizzle.
// لا يستورد electron — قابل للاختبار منفردًا.
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCustomer = createCustomer;
exports.updateCustomer = updateCustomer;
exports.deleteCustomer = deleteCustomer;
exports.searchCustomers = searchCustomers;
exports.getCustomerById = getCustomerById;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const sync_1 = require("../../lib/sync");
const dateUtils_1 = require("../../lib/dateUtils");
const errors_1 = require("../../middleware/errors");
// ============================================================
// create — إنشاء زبون جديد
// ============================================================
async function createCustomer(input, session) {
    const db = (0, db_1.getDb)();
    const ccp = (0, dateUtils_1.padCcp)(input.ccp); // ضمان 10 أرقام بأصفار بادئة
    const ccpNormalized = (0, dateUtils_1.normalizeCcp)(ccp);
    // التحقق من عدم تكرار CCP لنفس المحل
    const existing = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.customers.ccp, ccp), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all();
    if (existing.length > 0) {
        throw new errors_1.BusinessRuleError("زبون بنفس CCP موجود بالفعل في هذا المحل.");
    }
    // التحقق من وجود المحل قبل insert — يفادي FOREIGN KEY constraint failed
    // الغامض من SQLite عندما يكون session.storeId عالقًا (محل محذوف بعد إعادة
    // تهيئة الـ DB). نحوّله إلى NotFoundError واضح يلتقطه الـ frontend guard
    // ويوجّه المستخدم لإعادة تسجيل الدخول.
    const storeRow = db
        .select({ id: schema_1.stores.id })
        .from(schema_1.stores)
        .where((0, drizzle_orm_1.eq)(schema_1.stores.id, session.storeId))
        .limit(1)
        .all();
    if (storeRow.length === 0) {
        throw new errors_1.NotFoundError("المحل غير موجود.");
    }
    const uuid = (0, sync_1.generateUuid)();
    const created = db
        .insert(schema_1.customers)
        .values({
        uuid,
        storeId: session.storeId,
        firstName: input.firstName,
        lastName: input.lastName,
        ccp,
        ccpKey: input.ccpKey,
        ccpNormalized,
        phone: input.phone ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
        deviceId: session.deviceId ?? null,
    })
        .returning().get();
    // كتابة change_log
    (0, sync_1.logChange)({
        tx: db,
        uuid,
        tableName: "customers",
        operation: "insert",
        data: created,
        session,
    });
    return created;
}
// ============================================================
// update — تعديل زبون
// ============================================================
async function updateCustomer(input, session) {
    const db = (0, db_1.getDb)();
    const existing = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, input.id), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all()[0];
    if (!existing) {
        throw new errors_1.NotFoundError("الزبون غير موجود.");
    }
    // إذا CCP تغيّر، تحقق من التفرّد
    if (input.ccp && input.ccp !== existing.ccp) {
        const ccp = (0, dateUtils_1.padCcp)(input.ccp);
        const dup = db
            .select()
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.customers.ccp, ccp), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
            .limit(1)
            .all();
        if (dup.length > 0 && dup[0].id !== input.id) {
            throw new errors_1.BusinessRuleError("زبون آخر بنفس CCP موجود.");
        }
    }
    const updated = db
        .update(schema_1.customers)
        .set({
        ...(input.firstName && { firstName: input.firstName }),
        ...(input.lastName && { lastName: input.lastName }),
        ...(input.ccp && {
            ccp: (0, dateUtils_1.padCcp)(input.ccp),
            ccpNormalized: (0, dateUtils_1.normalizeCcp)((0, dateUtils_1.padCcp)(input.ccp)),
        }),
        ...(input.ccpKey && { ccpKey: input.ccpKey }),
        ...(input.phone !== undefined && { phone: input.phone ?? null }),
        ...(input.address !== undefined && { address: input.address ?? null }),
        ...(input.notes !== undefined && { notes: input.notes ?? null }),
        updatedAt: new Date().toISOString(),
        version: existing.version + 1,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, input.id))
        .returning().get();
    (0, sync_1.logChange)({
        tx: db,
        uuid: existing.uuid,
        tableName: "customers",
        operation: "update",
        data: updated,
        session,
    });
    return updated;
}
// ============================================================
// delete (soft) — تعطيل الزبون
// ============================================================
async function deleteCustomer(id, session) {
    const db = (0, db_1.getDb)();
    const existing = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, id), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all()[0];
    if (!existing) {
        throw new errors_1.NotFoundError("الزبون غير موجود.");
    }
    db.update(schema_1.customers)
        .set({
        deletedAt: new Date().toISOString(),
        isActive: false,
        updatedAt: new Date().toISOString(),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, id))
        .run();
    (0, sync_1.logChange)({
        tx: db,
        uuid: existing.uuid,
        tableName: "customers",
        operation: "delete",
        data: null,
        session,
    });
    return { success: true };
}
// ============================================================
// search — بحث بالاسم / CCP / الهاتف
// ============================================================
// إصلاح خلل «مسافة في البحث ⇒ لا نتائج»:
// 1) تطبيع النص: قصّ الفراغات الطرفية + دمج الفراغات المتعددة داخليًا،
//    فأي مسافة زائدة (بادئة/خاتمة/مكررة) لم تعد تُفشل المطابقة.
// 2) تقسيم النص إلى كلمات: كل كلمة يجب أن تطابق أحد الحقول
//    (AND بين الكلمات، OR داخل الكلمة) — «ahmed ben» ترجع زبونًا
//    اسمه الأول «Ahmed» ولقبه «Benali»، وهو ما كان مستحيلًا سابقًا
//    لأن LIKE %ahmed ben% لا يطابق أي حقل منفرد.
// 3) نص فارغ (أو مسافات فقط) ⇒ بلا فلتر بحث ⇒ القائمة كاملة.
async function searchCustomers(input, session) {
    const db = (0, db_1.getDb)();
    const normalizedQuery = input.query.trim().replace(/\s+/g, " ");
    const tokens = normalizedQuery ? normalizedQuery.split(" ") : [];
    const tokenMatches = tokens.map((token) => {
        const pattern = `%${token}%`;
        return (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.customers.lastName, pattern), (0, drizzle_orm_1.like)(schema_1.customers.firstName, pattern), (0, drizzle_orm_1.like)(schema_1.customers.ccp, pattern), (0, drizzle_orm_1.like)(schema_1.customers.ccpNormalized, pattern), (0, drizzle_orm_1.like)(schema_1.customers.phone, pattern));
    });
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt), ...tokenMatches);
    const [rows, totalResult] = await Promise.all([
        db
            .select()
            .from(schema_1.customers)
            .where(whereClause)
            .limit(input.pageSize)
            .offset((input.page - 1) * input.pageSize)
            .orderBy(schema_1.customers.lastName, schema_1.customers.firstName)
            .all(),
        db
            .select({ value: (0, drizzle_orm_1.count)() })
            .from(schema_1.customers)
            .where(whereClause)
            .all(),
    ]);
    const total = totalResult[0]?.value ?? 0;
    return {
        items: rows,
        total,
        page: input.page,
        pageSize: input.pageSize,
        totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
    };
}
// ============================================================
// get — زبون واحد بالـ ID
// ============================================================
async function getCustomerById(id, session) {
    const db = (0, db_1.getDb)();
    const customer = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, id), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all()[0];
    if (!customer) {
        throw new errors_1.NotFoundError("الزبون غير موجود.");
    }
    return customer;
}
