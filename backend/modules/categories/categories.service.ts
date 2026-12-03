
import { eq, and, isNull, asc, ne, count } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { categories, contractItems } from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./categories.schema";

// ============================================================
// DTO — الشكل المُعاد للواجهة (يتطابق مع CategoryResult في types/ipc.ts)
// ============================================================
export interface CategoryDto {
  id: number;
  name: string;
  ccpAccount: string;
  ccpKey: string;
  notes: string | null;
  isActive: boolean;
  updatedAt: string;
}

function toDto(row: typeof categories.$inferSelect): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    ccpAccount: row.ccpAccount,
    ccpKey: row.ccpKey,
    notes: row.notes,
    isActive: row.isActive,
    updatedAt: row.updatedAt,
  };
}

// ============================================================
// Helpers
// ============================================================

// عدد البنود النشطة (غير المحذوفة) المرتبطة بفئة
// — يُستعمل لحماية الحذف
function countActiveItems(
  db: ReturnType<typeof getDb>,
  categoryId: number
): number {
  const rows = db
    .select({ value: count() })
    .from(contractItems)
    .where(
      and(
        eq(contractItems.categoryId, categoryId),
        isNull(contractItems.deletedAt),
        ne(contractItems.status, "cancelled")
      )
    )
    .all();
  return rows[0]?.value ?? 0;
}

// ============================================================
// list — فئات المحل (مرتبة بالاسم)
// ============================================================

export async function listCategories(
  session: Session,
  activeOnly = false
): Promise<CategoryDto[]> {
  const db = getDb();

  const rows = db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.storeId, session.storeId),
        isNull(categories.deletedAt),
        ...(activeOnly ? [eq(categories.isActive, true)] : [])
      )
    )
    .orderBy(asc(categories.name))
    .all();

  return rows.map(toDto);
}

// ============================================================
// getCategoryById
// ============================================================

export async function getCategoryById(
  id: number,
  session: Session
): Promise<CategoryDto> {
  const db = getDb();

  const row = db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.id, id),
        eq(categories.storeId, session.storeId),
        isNull(categories.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!row) {
    throw new NotFoundError("الفئة غير موجودة.");
  }

  return toDto(row);
}

// ============================================================
// create — فئة جديدة (اسم فريد لكل محل + حساب CCP خاص)
// ============================================================

export async function createCategory(
  input: CreateCategoryInput,
  session: Session
): Promise<CategoryDto> {
  const db = getDb();

  // 1. تفرد الاسم (يمنع الالتباس في قوائم الاختيار)
  const dupName = db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.storeId, session.storeId),
        eq(categories.name, input.name),
        isNull(categories.deletedAt)
      )
    )
    .limit(1)
    .all();

  if (dupName.length > 0) {
    throw new BusinessRuleError(`توجد فئة بنفس الاسم: ${input.name}`);
  }

  // 2. إنشاء
  const uuid = generateUuid();
  const row = db
    .insert(categories)
    .values({
      uuid,
      storeId: session.storeId,
      name: input.name,
      ccpAccount: input.ccpAccount,
      ccpKey: input.ccpKey ?? "00",
      notes: input.notes ?? null,
      isActive: input.isActive ?? true,
      deviceId: session.deviceId ?? null,
    })
    .returning().get();

  logChange({
    tx: db,
    uuid,
    tableName: "categories",
    operation: "insert",
    data: row,
    session,
  });

  logger.info(
    `[categories] فئة جديدة "${input.name}" في المحل ${session.storeId}`
  );

  return toDto(row);
}

// ============================================================
// update — تعديل فئة (patch جزئي)
// ============================================================

export async function updateCategory(
  input: UpdateCategoryInput,
  session: Session
): Promise<CategoryDto> {
  const db = getDb();

  const existing = db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.id, input.id),
        eq(categories.storeId, session.storeId),
        isNull(categories.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الفئة غير موجودة.");
  }

  const patch = input.patch;

  // تفرد الاسم — فقط إذا تغيّر فعلًا
  if (patch.name !== undefined && patch.name !== existing.name) {
    const dupName = db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.storeId, session.storeId),
          eq(categories.name, patch.name),
          isNull(categories.deletedAt),
          ne(categories.id, input.id)
        )
      )
      .limit(1)
      .all();

    if (dupName.length > 0) {
      throw new BusinessRuleError(`توجد فئة بنفس الاسم: ${patch.name}`);
    }
  }

  const updated = db
    .update(categories)
    .set({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.ccpAccount !== undefined
        ? { ccpAccount: patch.ccpAccount }
        : {}),
      ...(patch.ccpKey !== undefined ? { ccpKey: patch.ccpKey } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(categories.id, input.id),
        eq(categories.storeId, session.storeId)
      )
    )
    .returning().get();

  logChange({
    tx: db,
    uuid: existing.uuid,
    tableName: "categories",
    operation: "update",
    data: updated,
    session,
  });

  logger.info(
    `[categories] تحديث الفئة #${input.id} في المحل ${session.storeId}`
  );

  return toDto(updated);
}

// ============================================================
// remove — حذف ناعم (إلا إذا كانت مرتبطة ببنود نشطة)
// ============================================================

export async function deleteCategory(
  id: number,
  session: Session
): Promise<{ success: true }> {
  const db = getDb();

  const existing = db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.id, id),
        eq(categories.storeId, session.storeId),
        isNull(categories.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("الفئة غير موجودة.");
  }

  // الحماية: بنود نشطة مرتبطة؟ → إيقاف بدل حذف
  const used = countActiveItems(db, id);
  if (used > 0) {
    throw new BusinessRuleError(
      `لا يمكن حذف الفئة — مرتبطة بـ ${used} بند نشط. أوقفها (نشطة ✗) بدلًا من حذفها؛ البنود القديمة تستمر في الطباعة على حسابها.`
    );
  }

  db.update(categories)
    .set({
      deletedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(eq(categories.id, id), eq(categories.storeId, session.storeId))
    )
    .run();

  logChange({
    tx: db,
    uuid: existing.uuid,
    tableName: "categories",
    operation: "delete",
    data: null,
    session,
  });

  logger.info(`[categories] حذف الفئة #${id} في المحل ${session.storeId}`);

  return { success: true };
}