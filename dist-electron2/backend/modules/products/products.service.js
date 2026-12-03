"use strict";
// backend/modules/products/products.service.ts
// منطق إدارة الأجهزة الكهرومنزلية.
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProduct = createProduct;
exports.updateProduct = updateProduct;
exports.deleteProduct = deleteProduct;
exports.searchProducts = searchProducts;
exports.getProductById = getProductById;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const sync_1 = require("../../lib/sync");
const errors_1 = require("../../middleware/errors");
async function createProduct(input, session) {
    const db = (0, db_1.getDb)();
    const uuid = (0, sync_1.generateUuid)();
    const created = db
        .insert(schema_1.products)
        .values({
        uuid,
        storeId: session.storeId,
        name: input.name,
        description: input.description ?? null,
        costPrice: input.costPrice ?? null,
        suggestedPrice: input.suggestedPrice ?? null,
        category: input.category ?? null,
        serialNumber: input.serialNumber ?? null,
        deviceId: session.deviceId ?? null,
    })
        .returning().get();
    (0, sync_1.logChange)({
        tx: db,
        uuid,
        tableName: "products",
        operation: "insert",
        data: created,
        session,
    });
    return created;
}
async function updateProduct(input, session) {
    const db = (0, db_1.getDb)();
    const existing = db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, input.id), (0, drizzle_orm_1.eq)(schema_1.products.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.products.deletedAt)))
        .limit(1)
        .all()[0];
    if (!existing) {
        throw new errors_1.NotFoundError("الجهاز غير موجود.");
    }
    const updated = db
        .update(schema_1.products)
        .set({
        ...(input.name && { name: input.name }),
        ...(input.description !== undefined && { description: input.description ?? null }),
        ...(input.costPrice !== undefined && { costPrice: input.costPrice ?? null }),
        ...(input.suggestedPrice !== undefined && {
            suggestedPrice: input.suggestedPrice ?? null,
        }),
        ...(input.category !== undefined && { category: input.category ?? null }),
        ...(input.serialNumber !== undefined && {
            serialNumber: input.serialNumber ?? null,
        }),
        updatedAt: new Date().toISOString(),
        version: existing.version + 1,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.products.id, input.id))
        .returning().get();
    (0, sync_1.logChange)({
        tx: db,
        uuid: existing.uuid,
        tableName: "products",
        operation: "update",
        data: updated,
        session,
    });
    return updated;
}
async function deleteProduct(id, session) {
    const db = (0, db_1.getDb)();
    const existing = db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, id), (0, drizzle_orm_1.eq)(schema_1.products.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.products.deletedAt)))
        .limit(1)
        .all()[0];
    if (!existing) {
        throw new errors_1.NotFoundError("الجهاز غير موجود.");
    }
    db.update(schema_1.products)
        .set({
        deletedAt: new Date().toISOString(),
        isActive: false,
        updatedAt: new Date().toISOString(),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.products.id, id))
        .run();
    (0, sync_1.logChange)({
        tx: db,
        uuid: existing.uuid,
        tableName: "products",
        operation: "delete",
        data: null,
        session,
    });
    return { success: true };
}
// ============================================================
// search — بحث بالاسم / الفئة / الرقم التسلسلي
// ============================================================
// إصلاح خلل «مسافة في البحث ⇒ لا نتائج»:
// 1) تطبيع النص: قصّ الفراغات الطرفية + دمج الفراغات المتعددة داخليًا،
//    فأي مسافة زائدة (بادئة/خاتمة/مكررة) لم تعد تُفشل المطابقة.
// 2) تقسيم النص إلى كلمات: كل كلمة يجب أن تطابق أحد الحقول
//    (AND بين الكلمات، OR داخل الكلمة) — «climat samsung» ترجع جهازًا
//    اسمه «Climatiseur» ماركته «Samsung» في الحقلين معًا.
// 3) نص فارغ (أو مسافات فقط) ⇒ بلا فلتر بحث ⇒ القائمة كاملة.
async function searchProducts(input, session) {
    const db = (0, db_1.getDb)();
    const normalizedQuery = input.query.trim().replace(/\s+/g, " ");
    const tokens = normalizedQuery ? normalizedQuery.split(" ") : [];
    const tokenMatches = tokens.map((token) => {
        const pattern = `%${token}%`;
        return (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.products.name, pattern), (0, drizzle_orm_1.like)(schema_1.products.category, pattern), (0, drizzle_orm_1.like)(schema_1.products.serialNumber, pattern));
    });
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.products.deletedAt), ...tokenMatches);
    const [rows, totalResult] = await Promise.all([
        db
            .select()
            .from(schema_1.products)
            .where(whereClause)
            .limit(input.pageSize)
            .offset((input.page - 1) * input.pageSize)
            .orderBy(schema_1.products.name)
            .all(),
        db.select({ value: (0, drizzle_orm_1.count)() }).from(schema_1.products).where(whereClause).all(),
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
async function getProductById(id, session) {
    const db = (0, db_1.getDb)();
    const product = db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, id), (0, drizzle_orm_1.eq)(schema_1.products.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.products.deletedAt)))
        .limit(1)
        .all()[0];
    if (!product) {
        throw new errors_1.NotFoundError("الجهاز غير موجود.");
    }
    return product;
}
