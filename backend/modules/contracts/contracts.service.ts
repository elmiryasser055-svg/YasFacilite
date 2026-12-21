
import { eq, and, isNull, ne } from "drizzle-orm";
import { getDb } from "../../lib/db";
import {
  contracts,
  contractItems,
  installments,
  customers,
  products,
  categories,
  stores,
  referenceSequences,
} from "../../../db/schema";
import { logChange, generateUuid } from "../../lib/sync";
import {
  computeDFin,
  generateDueDates,
  fromIso,
  toIso,
  padCcp,
  getMonthYear,
} from "../../lib/dateUtils";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import type { Session } from "../../lib/auth";
import type { CreateContractItemInput } from "./contracts.schema";

// علامة إصدار خدمة العقود — للتشخيص فقط: تُرفق مع كل بند مُنشأ.
// إن لم تظهر في نتيجة الحفظ (serviceVersion) فالنسخة المشغّلة من هذا
// الملف قديمة (لم تُنسخ أو التطبيق لم يُعاد تشغيله).
const CONTRACTS_SERVICE_VERSION = "v3-free-product-name";

// ============================================================
// createContractItem — القلب: عقد + بند + أقساط في transaction
// ============================================================

export async function createContractItem(
  input: CreateContractItemInput,
  session: Session
) {
  const db = getDb();

  return db.transaction((tx) => {
    // 1. التحقق من الزبون
    const customer = tx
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

    // 2. المنتج — إما اختيار من الكتالوج (productId) أو اسم حر مكتوب
    //    (productName). productId nullable في المخطط عمدًا: البند يحفظ
    //    snapshot الاسم وسعر التكلفة وقت البيع، والمنتج نفسه قد لا يوجد
    //    في الكتالوج إطلاقًا (بند بجهاز مبيع يدويًا مثلًا).
    let product: typeof products.$inferSelect | null = null;
    if (input.productId != null) {
      product =
        tx
          .select()
          .from(products)
          .where(
            and(
              eq(products.id, input.productId),
              eq(products.storeId, session.storeId),
              isNull(products.deletedAt)
            )
          )
          .limit(1)
          .all()[0] ?? null;

      if (!product) {
        throw new NotFoundError("المنتج غير موجود.");
      }
    }

    // اسم المنتج المُحفظ في snapshot — من الكتالوج أو الاسم المكتوب حرًا.
    // (الـ schema يضمن وجود أحدهما عبر refine — هذا حاجز دفاعي إضافي)
    const productNameSnapshot = product
      ? product.name
      : (input.productName ?? "").trim();

    if (!productNameSnapshot) {
      throw new BusinessRuleError(
        "المنتج مطلوب — اختر من القائمة أو اكتب اسم المنتج."
      );
    }

    // 2.5 (الفئات) التحقق من الفئة إن أُرسلت
    //     الفئة تحدد حساب CCP المُوجَّه إليه وصل الاستقطاع فقط —
    //     تصنيف العقود بالفئات المسجلة في قاعدة البيانات. تواريخ
    //     الأقساط تتبع ddebut ولا علاقة لليوم بالفئة.
    let category: typeof categories.$inferSelect | null = null;
    if (input.categoryId != null) {
      category = tx
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.id, input.categoryId),
            eq(categories.storeId, session.storeId),
            isNull(categories.deletedAt)
          )
        )
        .limit(1)
        .all()[0] ?? null;

      if (!category) {
        throw new NotFoundError("الفئة غير موجودة.");
      }
      if (!category.isActive) {
        throw new BusinessRuleError(
          `الفئة "${category.name}" موقوفة — اختر فئة نشطة أو أنشئ بندًا بدون فئة.`
        );
      }
    }

    // 3. قراءة المحل (للـ snapshots)
    const store = tx
      .select()
      .from(stores)
      .where(eq(stores.id, session.storeId))
      .limit(1)
      .all()[0];

    // 4. تحليل تاريخ البداية
    const ddebutDate = fromIso(input.ddebut);
    const year = ddebutDate.getFullYear();

    // يوم الاقتطاع مشتق من ddebut — كل قسط يقع في نفس يوم الشهر
    // (1-31) بدون اختيار 10/30. قيمة مُرسلة من واجهة قديمة تُحترم.
    const jourPrel = (input.jourPrel ?? ddebutDate.getDate()) as 10 | 30;

    // 5. إيجاد أو إنشاء عقد للزبون في هذه السنة
    let contract = tx
      .select()
      .from(contracts)
      .where(
        and(
          eq(contracts.storeId, session.storeId),
          eq(contracts.customerId, input.customerId),
          eq(contracts.year, year),
          eq(contracts.status, "active"),
          isNull(contracts.deletedAt)
        )
      )
      .limit(1)
      .all()[0];

    if (!contract) {
      // إنشاء عقد جديد — خذ تسلسل جديد
      const contractUuid = generateUuid();

      // قراءة أو إنشاء reference_sequences
      let refSeq = tx
        .select()
        .from(referenceSequences)
        .where(
          and(
            eq(referenceSequences.storeId, session.storeId),
            eq(referenceSequences.year, year)
          )
        )
        .limit(1)
        .all()[0];

      if (!refSeq) {
        refSeq = tx
          .insert(referenceSequences)
          .values({
            storeId: session.storeId,
            year,
            nextSequence: 1,
          })
          .returning().get();
      }

      const sequence = refSeq.nextSequence;
      tx.update(referenceSequences)
        .set({ nextSequence: sequence + 1 })
        .where(eq(referenceSequences.id, refSeq.id))
        .run();

      contract = tx
        .insert(contracts)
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

      logChange({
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
      .from(contractItems)
      .where(
        and(
          eq(contractItems.contractId, contract.id),
          eq(contractItems.storeId, session.storeId),
          isNull(contractItems.deletedAt)
        )
      )
      .all();

    const suffix = existingItems.length + 1;

    // 7. توليد المرجع: FP + YY + NNNN + suffix
    const yy = String(year).slice(-2);
    const seqStr = String(contract.sequence).padStart(4, "0");
    const reference = `FP${yy}${seqStr}${suffix}`;

    // التحقق من عدم تكرار المرجع
    const dupRef = tx
      .select()
      .from(contractItems)
      .where(
        and(
          eq(contractItems.storeId, session.storeId),
          eq(contractItems.reference, reference)
        )
      )
      .limit(1)
      .all();

    if (dupRef.length > 0) {
      throw new BusinessRuleError(
        `المرجع ${reference} موجود بالفعل. تأكد من تسلسل المراجع.`
      );
    }

    // 8. حساب DFin
    const dfin = computeDFin(ddebutDate, input.nbrEcheance, jourPrel);

    // 9. إنشاء البند
    //    productId = null عند الاسم الحر — snapshot يحمل كل شيء وقت البيع.
    const itemUuid = generateUuid();
    const item = tx
      .insert(contractItems)
      .values({
        uuid: itemUuid,
        storeId: session.storeId,
        contractId: contract.id,
        productId: input.productId ?? null,
        categoryId: input.categoryId ?? null,
        productNameSnapshot,
        productCostPriceSnapshot: product?.costPrice ?? null,
        sellingPrice: input.sellingPrice,
        amount: input.amount,
        nbrEcheance: input.nbrEcheance,
        jourPrel,
        ddebut: toIso(ddebutDate),
        dfin,
        reference,
        suffix,
        status: "active",
        deviceId: session.deviceId ?? null,
      })
      .returning().get();

    logChange({
      tx,
      uuid: itemUuid,
      tableName: "contract_items",
      operation: "insert",
      data: item,
      session,
    });

    // 10. توليد الأقساط (N قسط)
    const dueDates = generateDueDates(ddebutDate, input.nbrEcheance, jourPrel);

    // Snapshots للأقساط
    const customerNameSnapshot = `${customer.lastName} ${customer.firstName}`;
    const customerCcpSnapshot = customer.ccp;
    const customerCcpKeySnapshot = customer.ccpKey;

    for (let i = 0; i < dueDates.length; i++) {
      const dueDate = dueDates[i];
      const { month, year: dueYear } = getMonthYear(dueDate);
      const instUuid = generateUuid();

      const inst = tx
        .insert(installments)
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
          jourPrel,
          sortOrder: i + 1,
          dueDate: toIso(dueDate),
          dueMonth: month,
          dueYear: dueYear,
          status: "pending",
          deviceId: session.deviceId ?? null,
        })
        .returning().get();

      logChange({
        tx,
        uuid: instUuid,
        tableName: "installments",
        operation: "insert",
        data: inst,
        session,
      });
    }

    // علامة الإصدار تُرفق بالنتيجة (حقل runtime للتشخيص — لا يُخزن في القاعدة)
    return { ...item, serviceVersion: CONTRACTS_SERVICE_VERSION };
  });
}

// ============================================================
// getByCustomer — كل عقود زبون
// ============================================================

export async function getContractsByCustomer(
  customerId: number,
  session: Session
) {
  const db = getDb();
  return db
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
}

// ============================================================
// getContractById
// ============================================================

export async function getContractById(id: number, session: Session) {
  const db = getDb();
  const contract = db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.id, id),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!contract) {
    throw new NotFoundError("العقد غير موجود.");
  }

  return contract;
}

// ============================================================
// getItemsByContract — بنود عقد
// ============================================================

export async function getItemsByContract(
  contractId: number,
  session: Session
) {
  const db = getDb();
  return db
    .select()
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        eq(contractItems.contractId, contractId),
        isNull(contractItems.deletedAt)
      )
    )
    .orderBy(contractItems.suffix)
    .all();
}

// ============================================================
// getInstallmentsByContract — دفعات (أقساط) عقد
// ============================================================
// كل أقساط بنود العقد مرتّبة حسب المرجع ثم رقم القسط — تُعرض في
// صفحة العقود عند اختيار زبون ثم عقد (قسم «دفعات العقد»).
// [تقسيم الاقتطاع] نستبعد الأصول المقسّمة (status="split") — أجزاؤها
// تظهر مكانها كسطور مستقلة بمراجع FP...-N (نفس سلوك debits:getMonthly).
// الربط بـ contract_items غير المحذوفة دفاعي إضافي: الأقساط تُحذف
// cascade مع البند أصلًا.
export async function getInstallmentsByContract(
  contractId: number,
  session: Session
) {
  const db = getDb();

  // التحقق من وجود العقد ضمن هذا المحل (يمنع قراءة عقد محل آخر)
  const contract = db
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        eq(contracts.id, contractId),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!contract) {
    throw new NotFoundError("العقد غير موجود.");
  }

  return db
    .select({ installment: installments })
    .from(installments)
    .innerJoin(
      contractItems,
      and(
        eq(installments.contractItemId, contractItems.id),
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt)
      )
    )
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.contractId, contractId),
        ne(installments.status, "split")
      )
    )
    // ترتيب ثانوي بالمرجع ثم رقم القسط: أقساط كل بند متجاورة،
    // وأجزاء التقسيم (-1، -2...) تظهر متجاورة تحت بند نفسها.
    .orderBy(installments.reference, installments.sortOrder, installments.splitIndex)
    .all()
    .map((r) => r.installment);
}

// ============================================================
// deleteContractItem (soft) — حذف بند مع أقساطه (cascade)
// ============================================================

export async function deleteContractItem(
  id: number,
  session: Session
): Promise<{ success: true }> {
  const db = getDb();
  const existing = db
    .select()
    .from(contractItems)
    .where(
      and(
        eq(contractItems.id, id),
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!existing) {
    throw new NotFoundError("البند غير موجود.");
  }

  db.update(contractItems)
    .set({
      deletedAt: new Date().toISOString(),
      status: "cancelled",
      updatedAt: new Date().toISOString(),
    })
    .where(eq(contractItems.id, id))
    .run();

  // الأقساط تُحذف بـ cascade (hard delete من schema)
  logChange({
    tx: db,
    uuid: existing.uuid,
    tableName: "contract_items",
    operation: "delete",
    data: null,
    session,
  });

  return { success: true };
}

// ============================================================
// حذف العقد (soft) — العقد + بنوده + أقساطه في transaction واحدة
// ============================================================
// [لماذا علامة حذف على الأقساط أيضًا؟] تقارير الملخص/الاتجاه/المتأخرات/
// المتوقفين عن الدفع تقرأ installments مباشرة (بلا JOIN مع contract_items)
// بفلتر isNull(installments.deletedAt) وحده — لو حذفنا العقد وبنوده فقط
// لأستمرت أقساطه في الظهور للزبون في كل التقارير. علامة الحذف على الأقساط
// تجعل العقد يختفي كوحدة واحدة من كل الشاشات والتقارير والتصدير.
// الحذف ناعم في كل الطبقات (لا DELETE فعلي) — تُسجَّل كل عمليات الحذف
// في change_log (delete لكل بند + العقد) مع بقاء أقساط محتسبة مسبقًا
// في القاعدة كسجل مرجعي غير مرئي.
//
// ملاحظة أخلاقية على logChange للأقساط: لا نكتب entry لكل قسط (قد تبلغ
// 120 قسطًا للعقد الواحد) — entry حذف البند يكفي لأن الأقساط يملكها
// cascade في schema، وحذف العقد entry واحد يغطي مجموعته.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = any; // transaction context (BetterSQLite3Database or SQLiteTransaction) — نفس نمط sync.ts

export interface ContractCascadeResult {
  itemsDeleted: number;
  installmentsDeleted: number;
}

// helper داخلي — يُنفَّذ داخل transaction المستدعي (deleteContract أو
// deleteCustomer من customers.service). يستقبل tx وليس db لضمان ذرّية العملية.
function softDeleteContractCascade(
  tx: AnyDb,
  contract: typeof contracts.$inferSelect,
  session: Session,
  now: string
): ContractCascadeResult {
  // 1) البنود غير المحذوفة — علامة حذف + status cancelled (نفس سلوك deleteContractItem)
  const items = tx
    .select()
    .from(contractItems)
    .where(
      and(
        eq(contractItems.contractId, contract.id),
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt)
      )
    )
    .all();

  if (items.length > 0) {
    tx.update(contractItems)
      .set({ deletedAt: now, status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(contractItems.contractId, contract.id),
          isNull(contractItems.deletedAt)
        )
      )
      .run();
  }

  // 2) الأقساط غير المحذوفة (بما فيها أجزاء التقسيم split وأقساط محتسبة
  //    مسبقًا deducted/manual_paid) — علامة حذف ناعمة بلا تغيير status:
  //    عمود status لا يحمل قيمة "cancelled" في enum الأقساط.
  const instResult = tx
    .update(installments)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(installments.contractId, contract.id),
        isNull(installments.deletedAt)
      )
    )
    .run();

  // 3) العقد نفسه — علامة حذف + status cancelled
  tx.update(contracts)
    .set({ deletedAt: now, status: "cancelled", updatedAt: now })
    .where(eq(contracts.id, contract.id))
    .run();

  // 4) change_log — entry لكل بند + entry للعقد (الأقساط بلا entries —
  //    انظر الملاحظة أعلاه)
  for (const item of items) {
    logChange({
      tx,
      uuid: item.uuid,
      tableName: "contract_items",
      operation: "delete",
      data: null,
      session,
    });
  }
  logChange({
    tx,
    uuid: contract.uuid,
    tableName: "contracts",
    operation: "delete",
    data: null,
    session,
  });

  return {
    itemsDeleted: items.length,
    installmentsDeleted: instResult.changes,
  };
}

// deleteContract — حذف عقد واحد بكل ما يحتويه. تُستدعى من contracts:delete
// (زر «حذف العقد» في صفحة العقود) وتُرجع إحصائيات ما حُذف لعرضها للمستخدم.
export async function deleteContract(
  id: number,
  session: Session
): Promise<{ success: true; itemsDeleted: number; installmentsDeleted: number }> {
  const db = getDb();

  const contract = db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.id, id),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!contract) {
    throw new NotFoundError("العقد غير موجود.");
  }

  return db.transaction((tx) => {
    const result = softDeleteContractCascade(
      tx,
      contract,
      session,
      new Date().toISOString()
    );
    return { success: true as const, ...result };
  });
}

// deleteCustomerContracts — حذف كل عقود زبون (تُستدعى من customers.service
// داخل transaction حذف الزبون عند اختيار «حذف عقوده أيضًا»). تجلب العقود
// غير المحذوفة للزبون ثم تحذف كل واحد بـ cascade العقد → البنود → الأقساط.
export function deleteCustomerContracts(
  tx: AnyDb,
  customerId: number,
  session: Session,
  now: string
): { contractsDeleted: number; itemsDeleted: number; installmentsDeleted: number } {
  const customerContracts = tx
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.customerId, customerId),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .all();

  let itemsDeleted = 0;
  let installmentsDeleted = 0;
  for (const contract of customerContracts) {
    const r = softDeleteContractCascade(tx, contract, session, now);
    itemsDeleted += r.itemsDeleted;
    installmentsDeleted += r.installmentsDeleted;
  }

  return {
    contractsDeleted: customerContracts.length,
    itemsDeleted,
    installmentsDeleted,
  };
}

// ============================================================
// stopContractDeduction — توقيف اقتطاع عقد (رسالة توقيف الاقتطاع)
// ============================================================
// تُستدعى من صفحة الطباعة (StopPrelevementCompose) لكل عقد مختار عند
// طباعة رسالة توقيف الاقتطاع. العملية ذرّية في transaction واحدة:
//   1) كل الأقساط المعلّقة (pending) غير المحذوفة للعقد تصبح «متوقفة»
//      (stopped) — تختفي من دورة الاقتطاع الشهرية ومن تصدير ETAT
//      BALAYAGE وتبقى في المتأخرات (الدين باقٍ). القناة آمنة لإعادة
//      المحاولة: القسط المعلَّم مسبقًا لم يعد pending فلن يُلمس مرتين.
//   2) العقد النشط (active) يصبح «الاقتطاع متوقف» (stopped) — هذا ما
//      كان ينقص: بعد توقيف الاقتطاع كان العقد يواصل الظهور «نشطًا» في
//      صفحة العقود. العقود المكتملة/الملغاة تبقى بحالتها.
//   3) بنود العقد النشطة (active) تصبح «متوقفة» كذلك — بطاقة البند في
//      صفحة العقود تعكس الحقيقة نفسها.
// كل تعديل يُسجَّل في change_log (update لكل صف مُعدَّل — نفس نمط
// debits:updateStatus). المُعاد: عدد الأقساط التي علّمت «متوقفة» فعليًا.
export async function stopContractDeduction(
  id: number,
  session: Session
): Promise<{ success: true; installmentsStopped: number }> {
  const db = getDb();

  const contract = db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.id, id),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!contract) {
    throw new NotFoundError("العقد غير موجود.");
  }

  const now = new Date().toISOString();

  return db.transaction((tx) => {
    // 1) الأقساط المعلّقة → «متوقفة»
    const pending = tx
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.contractId, contract.id),
          eq(installments.storeId, session.storeId),
          eq(installments.status, "pending"),
          isNull(installments.deletedAt)
        )
      )
      .all();

    for (const inst of pending) {
      const updated = tx
        .update(installments)
        .set({
          status: "stopped",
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
        data: updated,
        session,
      });
    }

    // 2) العقد النشط → «الاقتطاع متوقف»
    if (contract.status === "active") {
      const updatedContract = tx
        .update(contracts)
        .set({
          status: "stopped",
          updatedAt: now,
          version: contract.version + 1,
        })
        .where(eq(contracts.id, contract.id))
        .returning().get();

      logChange({
        tx,
        uuid: contract.uuid,
        tableName: "contracts",
        operation: "update",
        data: updatedContract,
        session,
      });
    }

    // 3) بنود العقد النشطة → «متوقفة»
    const activeItems = tx
      .select()
      .from(contractItems)
      .where(
        and(
          eq(contractItems.contractId, contract.id),
          eq(contractItems.storeId, session.storeId),
          eq(contractItems.status, "active"),
          isNull(contractItems.deletedAt)
        )
      )
      .all();

    for (const item of activeItems) {
      const updatedItem = tx
        .update(contractItems)
        .set({
          status: "stopped",
          updatedAt: now,
          version: item.version + 1,
        })
        .where(eq(contractItems.id, item.id))
        .returning().get();

      logChange({
        tx,
        uuid: item.uuid,
        tableName: "contract_items",
        operation: "update",
        data: updatedItem,
        session,
      });
    }

    return { success: true as const, installmentsStopped: pending.length };
  });
}
