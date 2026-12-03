// backend/modules/products/products.service.ts
// منطق إدارة الأجهزة الكهرومنزلية.

import { eq, and, like, or, isNull, count } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { products } from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError } from "../../middleware/errors";
import type { Session } from "../../lib/auth";
import type {
  CreateProductInput,
  UpdateProductInput,
  SearchProductsInput,
} from "./products.schema";

export async function createProduct(input: CreateProductInput, session: Session) {
  const db = getDb();
  const uuid = generateUuid();
  const created = db
    .insert(products)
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

  logChange({
    tx: db,
    uuid,
    tableName: "products",
    operation: "insert",
    data: created,
    session,
  });

  return created;
}

export async function updateProduct(input: UpdateProductInput, session: Session) {
  const db = getDb();
  const existing = db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, input.id),
        eq(products.storeId, session.storeId),
        isNull(products.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الجهاز غير موجود.");
  }

  const updated = db
    .update(products)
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
    .where(eq(products.id, input.id))
    .returning().get();

  logChange({
    tx: db,
    uuid: existing.uuid,
    tableName: "products",
    operation: "update",
    data: updated,
    session,
  });

  return updated;
}

export async function deleteProduct(id: number, session: Session): Promise<{ success: true }> {
  const db = getDb();
  const existing = db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, id),
        eq(products.storeId, session.storeId),
        isNull(products.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الجهاز غير موجود.");
  }

  db.update(products)
    .set({
      deletedAt: new Date().toISOString(),
      isActive: false,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(products.id, id))
    .run();

  logChange({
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

export async function searchProducts(input: SearchProductsInput, session: Session) {
  const db = getDb();

  const normalizedQuery = input.query.trim().replace(/\s+/g, " ");
  const tokens = normalizedQuery ? normalizedQuery.split(" ") : [];

  const tokenMatches = tokens.map((token) => {
    const pattern = `%${token}%`;
    return or(
      like(products.name, pattern),
      like(products.category, pattern),
      like(products.serialNumber, pattern)
    );
  });

  const whereClause = and(
    eq(products.storeId, session.storeId),
    isNull(products.deletedAt),
    ...tokenMatches
  );

  const [rows, totalResult] = await Promise.all([
    db
      .select()
      .from(products)
      .where(whereClause)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize)
      .orderBy(products.name)
      .all(),
    db.select({ value: count() }).from(products).where(whereClause).all(),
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

export async function getProductById(id: number, session: Session) {
  const db = getDb();
  const product = db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, id),
        eq(products.storeId, session.storeId),
        isNull(products.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!product) {
    throw new NotFoundError("الجهاز غير موجود.");
  }

  return product;
}
