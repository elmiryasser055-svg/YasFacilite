// backend/modules/debits/debits.split.ts
// تحديث حالة القسط يدويًا + تقسيم القسط إلى أجزاء وإلغاء التقسيم.
// [تقسيم الاقتطاع] الأصل المقسّم يختفي من الشاشة/التصدير/المطابقة
// (status="split") ويُستعاد كاملًا عند الإلغاء.

import { eq, and, inArray } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { installments } from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type {
  SplitInstallmentInput,
  UnsplitInstallmentInput,
} from "./debits.schema";

// ============================================================
// updateInstallmentStatus — تحديث حالة قسط يدويًا
// ============================================================

export async function updateInstallmentStatus(
  installmentId: number,
  status: string,
  session: Session
): Promise<{ success: true }> {
  const db = getDb();
  const inst = db
    .select()
    .from(installments)
    .where(
      and(
        eq(installments.id, installmentId),
        eq(installments.storeId, session.storeId)
      )
    )
    .limit(1)
    .all()[0];

  if (!inst) {
    throw new NotFoundError("القسط غير موجود.");
  }

  // [تقسيم الاقتطاع] الأصل المقسّم لا يُعدَّل حالته يدويًا —
  // المسار الصحيح: إلغاء التقسيم أولًا ثم التعديل.
  if (inst.status === "split") {
    throw new BusinessRuleError(
      "القسط مقسّم — ألغِ التقسيم أولًا قبل تغيير حالته."
    );
  }

  db.update(installments)
    .set({
      status: status as any,
      updatedAt: new Date().toISOString(),
      version: inst.version + 1,
    })
    .where(eq(installments.id, installmentId))
    .run();

  logChange({
    tx: db,
    uuid: inst.uuid,
    tableName: "installments",
    operation: "update",
    data: { ...inst, status },
    session,
  });

  return { success: true };
}

// ============================================================
// splitInstallment — تقسيم قسط إلى أجزاء متساوية
// ============================================================
// مثال: قسط 8000 مع parts=4 → 4 أقساط × 2000:
//  - كل الأجزاء في نفس الشهر/السنة/اليوم (jourPrel) — تظهر كلها
//    كسطور مستقلة في نفس ملف ETAT BALAYAGE.
//  - كل جزء بمرجع ملوّن: FP2612001-1، FP2612001-2...
//  - المبلغ الأصلي يُقسم على السنتيم؛ أي كسور تُرصّ في الجزء الأخير
//    (8000/3 = 2666.66 ×2 ثم 2666.68 الأخير — المجموع 8000 بالضبط).
//  - الأصل لا يُحذف: حالته تصبح "split" فيختفي من الشاشة والتصدير
//    والمطابقة (أيها يصرف pending فقط)، ويُستعاد كاملًا عند الإلغاء.
//  - التقسيم للأقساط pending فقط، ولا تقسيم لجزء مقسّم مسبقًا.

export async function splitInstallment(
  input: SplitInstallmentInput,
  session: Session
): Promise<{ success: true; parts: number; partAmount: number }> {
  const db = getDb();
  const parent = db
    .select()
    .from(installments)
    .where(
      and(
        eq(installments.id, input.installmentId),
        eq(installments.storeId, session.storeId)
      )
    )
    .limit(1)
    .all()[0];

  if (!parent) {
    throw new NotFoundError("القسط غير موجود.");
  }

  // الأقساط المعلقة فقط — لم تُرسل للبنك بعد
  if (parent.status !== "pending") {
    throw new BusinessRuleError(
      "لا يمكن تقسيم القسط — التقسيم متاح للأقساط المعلقة فقط."
    );
  }

  // لا تقسيم لجزء مقسّم مسبقًا (تفادي سلاسل التقسيم المتداخلة)
  if (parent.splitParentId != null) {
    throw new BusinessRuleError(
      "هذا القسط جزء من تقسيم — لا يمكن تقسيمه مرة أخرى."
    );
  }

  // مبلغ يجب أن يسمح بأجزاء ≥ 0.01
  const totalCentimes = Math.round(parent.amount * 100);
  if (totalCentimes < input.parts) {
    throw new BusinessRuleError(
      "المبلغ صغير جدًا — لا يمكن تقسيمه على هذا العدد من الأجزاء."
    );
  }

  const baseCentimes = Math.floor(totalCentimes / input.parts);
  const lastCentimes = totalCentimes - baseCentimes * (input.parts - 1);
  const now = new Date().toISOString();

  // عملية ذرّية: إدخال الأجزاء + تعليم الأصل معًا
  db.transaction((tx) => {
    for (let i = 1; i <= input.parts; i++) {
      const partAmount =
        (i === input.parts ? lastCentimes : baseCentimes) / 100;
      const uuid = generateUuid();
      const created = tx
        .insert(installments)
        .values({
          uuid,
          storeId: parent.storeId,
          contractItemId: parent.contractItemId,
          contractId: parent.contractId,
          customerId: parent.customerId,
          customerNameSnapshot: parent.customerNameSnapshot,
          customerCcpSnapshot: parent.customerCcpSnapshot,
          customerCcpKeySnapshot: parent.customerCcpKeySnapshot,
          reference: `${parent.reference}-${i}`,
          amount: partAmount,
          jourPrel: parent.jourPrel,
          dueDate: parent.dueDate,
          dueMonth: parent.dueMonth,
          dueYear: parent.dueYear,
          sortOrder: parent.sortOrder,
          status: "pending",
          deviceId: session.deviceId ?? parent.deviceId,
          splitParentId: parent.id,
          splitIndex: i,
          splitTotal: input.parts,
          createdAt: now,
          updatedAt: now,
        })
        .returning().get();

      logChange({
        tx,
        uuid,
        tableName: "installments",
        operation: "insert",
        data: created,
        session,
      });
    }

    // الأصل: حالة "split" — يختفي من الشاشة/التصدير/المطابقة، ويحتفظ
    // بمبلغه الأصلي كسجل مرجعي يُستعاد عند إلغاء التقسيم.
    const updated = tx
      .update(installments)
      .set({
        status: "split",
        updatedAt: now,
        version: parent.version + 1,
      })
      .where(eq(installments.id, parent.id))
      .returning().get();

    logChange({
      tx,
      uuid: parent.uuid,
      tableName: "installments",
      operation: "update",
      data: updated,
      session,
    });
  });

  logger.info(
    `[debits] تقسيم قسط #${parent.id} (${parent.amount}) إلى ${input.parts} أجزاء`
  );

  return {
    success: true,
    parts: input.parts,
    partAmount: baseCentimes / 100,
  };
}

// ============================================================
// unsplitInstallment — إلغاء تقسيم واستعادة الأصل
// ============================================================
// يُستدعى بمعرّف الأصل أو بمعرّف أي جزء. الشروط:
//  - كل الأجزاء ما تزال pending (لم يُقتطع أي جزء بعد) — وإلا نرفض،
//    لأن حذف جزء مقتطع يمس التسوية مع البريد.
//  - حذف الأجزاء حذفًا فعليًا (سجلات مركّبة حديثًا) + استعادة الأصل
//    إلى "pending". كل ذلك ذريًا مع تسجيل change_log.

export async function unsplitInstallment(
  input: UnsplitInstallmentInput,
  session: Session
): Promise<{ success: true; restoredAmount: number }> {
  const db = getDb();
  const inst = db
    .select()
    .from(installments)
    .where(
      and(
        eq(installments.id, input.installmentId),
        eq(installments.storeId, session.storeId)
      )
    )
    .limit(1)
    .all()[0];

  if (!inst) {
    throw new NotFoundError("القسط غير موجود.");
  }

  // تحديد الأصل: إمّا هو نفسه (status="split") أو عبر splitParentId لأي جزء
  const parentId = inst.status === "split" ? inst.id : inst.splitParentId;
  if (parentId == null) {
    throw new BusinessRuleError("هذا القسط غير مقسّم أصلًا.");
  }

  const parent = db
    .select()
    .from(installments)
    .where(and(eq(installments.id, parentId), eq(installments.storeId, session.storeId)))
    .limit(1)
    .all()[0];

  if (!parent || parent.status !== "split") {
    throw new NotFoundError("القسط الأصلي المقسّم غير موجود.");
  }

  const parts = db
    .select()
    .from(installments)
    .where(eq(installments.splitParentId, parent.id))
    .all();

  if (parts.length === 0) {
    throw new BusinessRuleError("لا توجد أجزاء محفوظة لهذا التقسيم.");
  }

  const processed = parts.filter((p) => p.status !== "pending");
  if (processed.length > 0) {
    throw new BusinessRuleError(
      "لا يمكن إلغاء التقسيم — بعض الأجزاء عولجت (اقتطاع/رفض). عالجها يدويًا."
    );
  }

  const now = new Date().toISOString();

  db.transaction((tx) => {
    // حذف الأجزاء (مع تسجيلها في change_log قبل الحذف)
    for (const part of parts) {
      logChange({
        tx,
        uuid: part.uuid,
        tableName: "installments",
        operation: "delete",
        data: part,
        session,
      });
    }
    tx
      .delete(installments)
      .where(
        inArray(
          installments.id,
          parts.map((p) => p.id)
        )
      )
      .run();

    // استعادة الأصل
    const restored = tx
      .update(installments)
      .set({
        status: "pending",
        updatedAt: now,
        version: parent.version + 1,
      })
      .where(eq(installments.id, parent.id))
      .returning().get();

    logChange({
      tx,
      uuid: parent.uuid,
      tableName: "installments",
      operation: "update",
      data: restored,
      session,
    });
  });

  logger.info(
    `[debits] إلغاء تقسيم قسط #${parent.id} — استعادة ${parent.amount} وحذف ${parts.length} أجزاء`
  );

  return { success: true, restoredAmount: parent.amount };
}
