// backend/modules/customers/customers.service.ts
// منطق إدارة الزبائن + وصول DB عبر Drizzle.
// لا يستورد electron — قابل للاختبار منفردًا.

import { eq, and, like, or, isNull, count, sql, exists } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { customers, stores, contracts, contractItems } from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { padCcp, normalizeCcp } from "../../lib/dateUtils";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
// حذف عقود الزبون عند اختيار «حذف عقوده أيضًا» — من وحدة العقود (بلا
// استيراد عكسي: contracts.service لا يستورد customers.service).
import { deleteCustomerContracts } from "../contracts/contracts.service";
import type { Session } from "../../lib/auth";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
  SearchCustomersInput,
} from "./customers.schema";

// ============================================================
// create — إنشاء زبون جديد
// ============================================================

export async function createCustomer(
  input: CreateCustomerInput,
  session: Session
) {
  const db = getDb();
  const ccp = padCcp(input.ccp); // ضمان 10 أرقام بأصفار بادئة
  const ccpNormalized = normalizeCcp(ccp);

  // التحقق من عدم تكرار CCP لنفس المحل
  const existing = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.storeId, session.storeId),
        eq(customers.ccp, ccp),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all();

  if (existing.length > 0) {
    throw new BusinessRuleError(
      "زبون بنفس CCP موجود بالفعل في هذا المحل."
    );
  }

  // التحقق من وجود المحل قبل insert — يفادي FOREIGN KEY constraint failed
  // الغامض من SQLite عندما يكون session.storeId عالقًا (محل محذوف بعد إعادة
  // تهيئة الـ DB). نحوّله إلى NotFoundError واضح يلتقطه الـ frontend guard
  // ويوجّه المستخدم لإعادة تسجيل الدخول.
  const storeRow = db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.id, session.storeId))
    .limit(1)
    .all();
  if (storeRow.length === 0) {
    throw new NotFoundError("المحل غير موجود.");
  }

  const uuid = generateUuid();
  const created = db
    .insert(customers)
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
  logChange({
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

export async function updateCustomer(
  input: UpdateCustomerInput,
  session: Session
) {
  const db = getDb();
  const existing = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, input.id),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  // إذا CCP تغيّر، تحقق من التفرّد
  if (input.ccp && input.ccp !== existing.ccp) {
    const ccp = padCcp(input.ccp);
    const dup = db
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.storeId, session.storeId),
          eq(customers.ccp, ccp),
          isNull(customers.deletedAt)
        )
      )
      .limit(1)
      .all();

    if (dup.length > 0 && dup[0].id !== input.id) {
      throw new BusinessRuleError("زبون آخر بنفس CCP موجود.");
    }
  }

  const updated = db
    .update(customers)
    .set({
      ...(input.firstName && { firstName: input.firstName }),
      ...(input.lastName && { lastName: input.lastName }),
      ...(input.ccp && {
        ccp: padCcp(input.ccp),
        ccpNormalized: normalizeCcp(padCcp(input.ccp)),
      }),
      ...(input.ccpKey && { ccpKey: input.ccpKey }),
      ...(input.phone !== undefined && { phone: input.phone ?? null }),
      ...(input.address !== undefined && { address: input.address ?? null }),
      ...(input.notes !== undefined && { notes: input.notes ?? null }),
      updatedAt: new Date().toISOString(),
      version: existing.version + 1,
    })
    .where(eq(customers.id, input.id))
    .returning().get();

  logChange({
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
// delete (soft) — حذف الزبون (مع خيار حذف عقوده أيضًا)
// ============================================================
// نافذة الحذف في صفحة الزبائن تسأل المستخدم: «هل تريد حذف عقوده أيضًا؟»
// - deleteContracts=false (الافتراضي): يُحذف الزبون وحده — عقوده وأقساطه
//   تبقى في القاعدة كسجلات تاريخية (تختفي من الشاشات لأن كل الاستعلامات
//   تربط الزبون بـ isNull(deletedAt)، لكنها محفوظة للمراجعة).
// - deleteContracts=true: تُحذف كل عقوده أيضًا بـ cascade ناعم
//   (عقد → بنود → أقساط) عبر deleteCustomerContracts من contracts.service
//   داخل نفس transaction — إما أن يُحذف الزبون وعقوده معًا أو لا شيء.
// تُرجع إحصائيات ما حُذف لعرضها للمستخدم في رسالة النجاح.
export async function deleteCustomer(
  id: number,
  session: Session,
  deleteContracts = false
): Promise<{
  success: true;
  contractsDeleted: number;
  itemsDeleted: number;
  installmentsDeleted: number;
}> {
  const db = getDb();
  const existing = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, id),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  return db.transaction((tx) => {
    const now = new Date().toISOString();

    tx.update(customers)
      .set({
        deletedAt: now,
        isActive: false,
        updatedAt: now,
      })
      .where(eq(customers.id, id))
      .run();

    logChange({
      tx,
      uuid: existing.uuid,
      tableName: "customers",
      operation: "delete",
      data: null,
      session,
    });

    // حذف عقود الزبون أيضًا (اختياري من نافذة الحذف) — نفس transaction:
    // إن فشل حذف أي عقد يتراجع حذف الزبون معه (ذرّية كاملة).
    const cascade = deleteContracts
      ? deleteCustomerContracts(tx, id, session, now)
      : { contractsDeleted: 0, itemsDeleted: 0, installmentsDeleted: 0 };

    return { success: true as const, ...cascade };
  });
}

// ============================================================
// search — بحث بالاسم / CCP / الهاتف (+ فلتر فئة الاقتطاع اختياريًا)
// ============================================================
// إصلاح خلل «مسافة في البحث ⇒ لا نتائج»:
// 1) تطبيع النص: قصّ الفراغات الطرفية + دمج الفراغات المتعددة داخليًا،
//    فأي مسافة زائدة (بادئة/خاتمة/مكررة) لم تعد تُفشل المطابقة.
// 2) تقسيم النص إلى كلمات: كل كلمة يجب أن تطابق أحد الحقول
//    (AND بين الكلمات، OR داخل الكلمة) — «ahmed ben» ترجع زبونًا
//    اسمه الأول «Ahmed» ولقبه «Benali»، وهو ما كان مستحيلًا سابقًا
//    لأن LIKE %ahmed ben% لا يطابق أي حقل منفرد.
// 3) نص فارغ (أو مسافات فقط) ⇒ بلا فلتر بحث ⇒ القائمة كاملة.
// 4) categoryId (صفحة الطباعة): زبائن لهم بند واحد فأكثر في الفئة
//    المختارة عبر عقد غير محذوف — EXISTS حتى لا يكرّر JOIN الصفوف.

export async function searchCustomers(
  input: SearchCustomersInput,
  session: Session
) {
  const db = getDb();

  const normalizedQuery = input.query.trim().replace(/\s+/g, " ");
  const tokens = normalizedQuery ? normalizedQuery.split(" ") : [];

  const tokenMatches = tokens.map((token) => {
    const pattern = `%${token}%`;
    return or(
      like(customers.lastName, pattern),
      like(customers.firstName, pattern),
      like(customers.ccp, pattern),
      like(customers.ccpNormalized, pattern),
      like(customers.phone, pattern)
    );
  });

  // includeDeleted=true (صفحة العقود): يُضاف الزبائن المحذوفون الذين ما زالوا
  // يملكون عقدًا واحدًا غير محذوف — خيار «الإبقاء على عقوده» عند حذف الزبون
  // يجعل عقوده سجلات تاريخية، وهنا تُتيح صفحة العقود تصفّحها بدل اختفائها
  // (كان يُفهم خطأً أن الحذف أفقها). الزبائن النشطون يظهرون دائمًا.
  const includeDeletedFilter = input.includeDeleted
    ? or(
        isNull(customers.deletedAt),
        exists(
          db
            .select({ one: sql`1` })
            .from(contracts)
            .where(
              and(
                eq(contracts.customerId, customers.id),
                eq(contracts.storeId, session.storeId),
                isNull(contracts.deletedAt)
              )
            )
        )
      )
    : isNull(customers.deletedAt);

  // categoryId (فلتر الفئة — صفحة الطباعة): يُقصّ النتائج على الزبائن
  // الذين لديهم بند واحد فأكثر في الفئة المختارة عبر عقد غير محذوف.
  // EXISTS داخل الـ where — لا JOIN مباشر حتى لا يكرّر صفوف الزبون
  // (زبون له عدة بنود في نفس الفئة يظهر مرة واحدة).
  const categoryFilter = input.categoryId
    ? exists(
        db
          .select({ one: sql`1` })
          .from(contractItems)
          .innerJoin(contracts, eq(contractItems.contractId, contracts.id))
          .where(
            and(
              eq(contractItems.categoryId, input.categoryId),
              eq(contractItems.storeId, session.storeId),
              isNull(contractItems.deletedAt),
              eq(contracts.customerId, customers.id),
              eq(contracts.storeId, session.storeId),
              isNull(contracts.deletedAt)
            )
          )
      )
    : undefined;

  const whereClause = and(
    eq(customers.storeId, session.storeId),
    includeDeletedFilter,
    categoryFilter,
    ...tokenMatches
  );

  const [rows, totalResult] = await Promise.all([
    db
      .select()
      .from(customers)
      .where(whereClause)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize)
      .orderBy(customers.lastName, customers.firstName)
      .all(),
    db
      .select({ value: count() })
      .from(customers)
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

export async function getCustomerById(
  id: number,
  session: Session
) {
  const db = getDb();
  const customer = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, id),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!customer) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  return customer;
}
