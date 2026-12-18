// backend/modules/payments/payments.service.ts
// [تخصيص الدفع للعقود] — القلب الجديد للخدمة:
//   1) createPayment: عند تمرير installmentId تُخصَّص الدفعة للقسط داخل
//      transaction واحدة — إدراج الدفعة + تعليم القسط manual_paid.
//      لماذا؟ كل التقارير (الملخص الشهري / اتجاه السنة / المتأخرات /
//      المتوقفون عن الدفع) تحسب التحصيل من حالة الأقساط
//      (deducted + manual_paid) ولا تقرأ جدول payments — فبدون تغيير
//      حالة القسط يبقى المبلغ «طائرًا» لا يظهر في أي رقم.
//   2) getCustomerContractsOverview: عقود الزبون وبنوده مع المتبقي
//      لكل بند — نفس تعريف التقارير (المحصّل = deducted + manual_paid،
//      استبعاد split والمحذوف) حتى تبقى الأرقام متطابقة مع ReportsPage.

import { eq, and, isNull, inArray, ne } from "drizzle-orm";
import { getDb } from "../../lib/db";
import {
  payments,
  customers,
  contracts,
  contractItems,
  installments,
} from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type { CreatePaymentInput } from "./payments.schema";

// توليد رقم إيصال: REC-YYYY-NNNN
function generateReceiptNumber(storeId: number): string {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `REC-${year}-${storeId}-${random}`;
}

// الحالات المحصّلة — نفس تعريف reports.service.ts حرفيًا (COLLECTED_STATUSES)
const COLLECTED_STATUSES = ["deducted", "manual_paid"] as const;

function isCollected(status: string): boolean {
  return (COLLECTED_STATUSES as readonly string[]).includes(status);
}

// مقارنة مبالغ على السنتيم — REAL في SQLite قد يحمل كسور عشرية
function sameAmount(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}

// ============================================================
// createPayment — تسجيل دفعة مع تخصيص اختياري لقسط بعينه
// ============================================================
// المسارات:
//   A) installmentId ممرر (المسار المعتمد من الواجهة):
//      التحقق من القسط (يملكه الزبون، غير مقسّم، غير محصّل) + تطابق
//      المبلغ مع مبلغ القسط على السنتيم (حتى تبقى أرقام التقارير
//      صحيحة — لا دفعات جزئية على القسط الواحد) ثم transaction:
//      إدراج الدفعة مرتبطة بالقسط والبند + تعليم القسط manual_paid.
//      الأقساط المرفوضة/المعارضة/بحساب مغلق تُقبل هنا — هذا هو مسار
//      «دفع نقدي بديل بعد فشل الاقتطاع».
//   B) contractItemId فقط: دفعة على البند بلا قسط محدد — سجل نقدي
//      مرتبط بالبند لا يغيّر حالات الأقساط (تُعرض في السجل بمرجع البند).
//   C) بدون أي ربط: دفعة عامة على الزبون — سجل فقط (نفس السلوك القديم).
export async function createPayment(input: CreatePaymentInput, session: Session) {
  const db = getDb();

  // التحقق من الزبون
  const customer = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, input.customerId),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!customer) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  // ---------- المسار A: تخصيص الدفعة لقسط ----------
  if (input.installmentId != null) {
    const inst = db
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.id, input.installmentId),
          eq(installments.storeId, session.storeId),
          isNull(installments.deletedAt)
        )
      )
      .limit(1)
      .all()[0];

    if (!inst) {
      throw new NotFoundError("القسط غير موجود.");
    }

    // القسط يجب أن يملكه الزبون المختار نفسه — منع تخصيص دفعة زبون
    // لقسط زبون آخر حتى عن طريق الخطأ
    if (inst.customerId !== input.customerId) {
      throw new BusinessRuleError(
        "القسط المختار لا ينتمي لعقود هذا الزبون — اختر قسطًا من عقود الزبون."
      );
    }

    // الأصل المقسّم لا يُدفع عليه مباشرة — الأجزاء هي السطور الحقيقية
    if (inst.status === "split") {
      throw new BusinessRuleError(
        "القسط مقسّم — خصّص الدفع لأحد أجزائه بعد إلغاء التقسيم أو على الأجزاء نفسها."
      );
    }

    // لا دفع مزدوج — القسط المحصّل (مقتطع أو مدفوع نقدًا) مغلق
    if (isCollected(inst.status)) {
      throw new BusinessRuleError(
        "القسط محصّل بالفعل (مقتطع أو مدفوع نقدًا) — لا يمكن تخصيص دفعة له مرة أخرى."
      );
    }

    // تطابق المبلغ مع مبلغ القسط — التقارير تحصّل مبلغ القسط كاملًا
    // عند manual_paid، فالدفعة الأصغر/الأكبر ستخرق أرقام الملخص
    if (!sameAmount(input.amount, inst.amount)) {
      throw new BusinessRuleError(
        `المبلغ يجب أن يطابق مبلغ القسط (${inst.amount}) حتى تبقى أرقام التقارير صحيحة.`
      );
    }

    const uuid = generateUuid();
    const receiptNumber = generateReceiptNumber(session.storeId);
    const now = new Date().toISOString();

    // عملية ذرّية: إدراج الدفعة + تعليم القسط manual_paid معًا
    return db.transaction((tx) => {
      const created = tx
        .insert(payments)
        .values({
          uuid,
          storeId: session.storeId,
          customerId: input.customerId,
          // مرجع البند من القسط نفسه — مصدر الحقيقة الوحيد
          contractItemId: inst.contractItemId,
          installmentId: inst.id,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          paymentDate: input.paymentDate,
          receiptNumber,
          notes: input.notes ?? null,
          createdBy: session.userId,
          deviceId: session.deviceId ?? null,
        })
        .returning().get();

      logChange({
        tx,
        uuid,
        tableName: "payments",
        operation: "insert",
        data: created,
        session,
      });

      const updatedInst = tx
        .update(installments)
        .set({
          status: "manual_paid",
          updatedAt: now,
          version: inst.version + 1,
        })
        .where(eq(installments.id, inst.id))
        .returning().get();

      logChange({
        tx,
        uuid: inst.uuid,
        tableName: "installments",
        operation: "update",
        data: updatedInst,
        session,
      });

      logger.info(
        `[payments] دفعة مخصصة ${receiptNumber} (${input.amount}) للقسط #${inst.id} — الحالة الآن manual_paid`
      );

      return created;
    });
  }

  // ---------- المسار B: دفعة على البند بلا قسط ----------
  if (input.contractItemId != null) {
    const item = db
      .select()
      .from(contractItems)
      .where(
        and(
          eq(contractItems.id, input.contractItemId),
          eq(contractItems.storeId, session.storeId),
          isNull(contractItems.deletedAt)
        )
      )
      .limit(1)
      .all()[0];

    if (!item) {
      throw new NotFoundError("بند العقد غير موجود.");
    }

    // البند يجب أن يملكه الزبون نفسه (عبر العقد)
    const contract = db
      .select({ customerId: contracts.customerId })
      .from(contracts)
      .where(
        and(
          eq(contracts.id, item.contractId),
          eq(contracts.storeId, session.storeId)
        )
      )
      .limit(1)
      .all()[0];

    if (!contract || contract.customerId !== input.customerId) {
      throw new BusinessRuleError(
        "البند المختار لا ينتمي لعقود هذا الزبون."
      );
    }
  }

  // ---------- المسار C: دفعة عامة (أو على البند بلا قسط) ----------
  const uuid = generateUuid();
  const receiptNumber = generateReceiptNumber(session.storeId);

  const created = db
    .insert(payments)
    .values({
      uuid,
      storeId: session.storeId,
      customerId: input.customerId,
      contractItemId: input.contractItemId ?? null,
      installmentId: null,
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      paymentDate: input.paymentDate,
      receiptNumber,
      notes: input.notes ?? null,
      createdBy: session.userId,
      deviceId: session.deviceId ?? null,
    })
    .returning().get();

  logChange({
    tx: db,
    uuid,
    tableName: "payments",
    operation: "insert",
    data: created,
    session,
  });

  return created;
}

// ============================================================
// getPaymentsByCustomer — سجل دفعات الزبون (كما هو)
// ============================================================

export async function getPaymentsByCustomer(
  customerId: number,
  session: Session
) {
  const db = getDb();
  return db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.storeId, session.storeId),
        eq(payments.customerId, customerId),
        isNull(payments.deletedAt)
      )
    )
    .orderBy(payments.paymentDate)
    .all();
}

// ============================================================
// getCustomerContractsOverview — عقود الزبون وبنوده مع المتبقي
// ============================================================
// تخدم PaymentsPage (الطبقة الثانية): عند اختيار زبون تظهر عقوده
// ولكل بند: عدد الأقساط المحصّلة/الكلي والمدفوع والمتبقي + أسطر أشهر
// الدفع نفسها (الطبقة الثالثة تعرضها عند اختيار البند).
// قواعد الحساب مطابقة للتقارير حرفيًا:
//   - المحصّل = deducted + manual_paid
//   - استبعاد الأقساط المحذوفة (isNull deletedAt)
//   - استبعاد الأصل المقسّم (status="split") — أجزاؤه سطور مستقلة
//     بمراجع FP...-N (نفس سلوك debits:getMonthly والتقارير)
export async function getCustomerContractsOverview(
  customerId: number,
  session: Session
) {
  const db = getDb();

  // التحقق من الزبون ضمن هذا المحل
  const customer = db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.id, customerId),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!customer) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  // 1) عقود الزبون غير المحذوفة — مرتبة بالسنة
  const contractRows = db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.storeId, session.storeId),
        eq(contracts.customerId, customerId),
        isNull(contracts.deletedAt)
      )
    )
    .orderBy(contracts.year)
    .all();

  if (contractRows.length === 0) {
    return { contracts: [] };
  }

  const contractIds = contractRows.map((c) => c.id);

  // 2) بنود هذه العقود — مرتبة باللاحقة (suffix) داخل كل عقد
  const itemRows = db
    .select()
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        inArray(contractItems.contractId, contractIds),
        isNull(contractItems.deletedAt)
      )
    )
    .orderBy(contractItems.suffix)
    .all();

  if (itemRows.length === 0) {
    return {
      contracts: contractRows.map((c) => ({
        id: c.id,
        year: c.year,
        sequence: c.sequence,
        ref: contractRef(c.year, c.sequence),
        status: c.status,
        items: [],
        totals: { itemCount: 0, dueAmount: 0, paidAmount: 0, remainingAmount: 0 },
      })),
    };
  }

  const itemIds = itemRows.map((i) => i.id);

  // 3) أقساط هذه البنود — بلا محذوف ولا split؛ ترتيب: المرجع ثم رقم
  //    القسط (أجزاء التقسيم متجاورة تحت بند نفسها — نفس ترتيب
  //    contracts:getInstallments)
  const installmentRows = db
    .select()
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        inArray(installments.contractItemId, itemIds),
        isNull(installments.deletedAt),
        ne(installments.status, "split")
      )
    )
    .orderBy(installments.reference, installments.sortOrder, installments.splitIndex)
    .all();

  const instByItem = new Map<number, typeof installmentRows>();
  for (const inst of installmentRows) {
    const arr = instByItem.get(inst.contractItemId) ?? [];
    arr.push(inst);
    instByItem.set(inst.contractItemId, arr);
  }

  // 4) التجميع: بند → الإجماليات + أسطر الأشهر؛ عقد → بنوده وإجمالياته
  const overviewContracts = contractRows.map((contract) => {
    const items = itemRows
      .filter((i) => i.contractId === contract.id)
      .map((item) => {
        const insts = instByItem.get(item.id) ?? [];
        const dueAmount = insts.reduce((s, i) => s + i.amount, 0);
        const paid = insts.filter((i) => isCollected(i.status));
        const paidAmount = paid.reduce((s, i) => s + i.amount, 0);
        const remainingAmount = dueAmount - paidAmount;

        return {
          id: item.id,
          reference: item.reference,
          productNameSnapshot: item.productNameSnapshot,
          sellingPrice: item.sellingPrice,
          amount: item.amount,
          nbrEcheance: item.nbrEcheance,
          jourPrel: item.jourPrel,
          ddebut: item.ddebut,
          dfin: item.dfin,
          status: item.status,
          totalCount: insts.length,
          paidCount: paid.length,
          remainingCount: insts.length - paid.length,
          dueAmount,
          paidAmount,
          remainingAmount,
          installments: insts.map((i) => ({
            id: i.id,
            reference: i.reference,
            sortOrder: i.sortOrder,
            dueDate: i.dueDate,
            dueMonth: i.dueMonth,
            dueYear: i.dueYear,
            amount: i.amount,
            status: i.status,
            splitIndex: i.splitIndex,
            splitTotal: i.splitTotal,
          })),
        };
      });

    return {
      id: contract.id,
      year: contract.year,
      sequence: contract.sequence,
      ref: contractRef(contract.year, contract.sequence),
      status: contract.status,
      items,
      totals: {
        itemCount: items.length,
        dueAmount: items.reduce((s, i) => s + i.dueAmount, 0),
        paidAmount: items.reduce((s, i) => s + i.paidAmount, 0),
        remainingAmount: items.reduce((s, i) => s + i.remainingAmount, 0),
      },
    };
  });

  return { contracts: overviewContracts };
}

// مرجع العقد من (سنة، تسلسل) — FP + YY + NNNN — نفس صيغة contracts.service
function contractRef(year: number, sequence: number): string {
  return `FP${String(year).slice(-2)}${String(sequence).padStart(4, "0")}`;
}
