// backend/modules/debits/debits.export.ts
// تصدير ETAT BALAYAGE للزبائن الجدد بصيغة xlsx.
// [الأعمدة مثل السابق — البيانات للزبائن الجدد] الزر يصدّر ملف
// ETAT BALAYAGE بنفس أعمدة الملف السابق تمامًا (14 عمودًا: CompteA/
// CLE/NOM/PRENOM/MontantVo/CompteB/CLE/DDebut/DFin/Date Creation/
// Mois Traite/Nbr echeance/Jour Prel/Reference — ورقة Feuil1)، لكن
// بياناته الآن = الزبائن الجدد الذين **بدأوا عقودهم** في الشهر/السنة
// المختارين — بطلب المستخدم.
//  - الشرط: ddebut للبند داخل الشهر المطلوب (strftime '%Y-%m') —
//    أي العقود التي بدأ اقتطاعها في هذا الشهر، وليس شهر تسجيل الزبون
//    ولا شهر استحقاق باقي الأقساط.
//  - صف واحد لكل بند (item) بدأ في الشهر — زبون له بندان بدآ في نفس
//    الشهر يظهر بسطرين، كما في الملف السابق تمامًا.
//  - CompteB/CLE = حساب الفئة المرتبطة بالبند إن وُجدت، وإلا حساب
//    المحل (نفس توجيه الملف السابق).
//  - المستبعد دائمًا: الزبون/العقد/البند المحذوف ناعمًا (deletedAt)
//    + البنود والعقود الملغاة (status="cancelled" — ليست عقودًا
//    فعلية تُرسل للبنك).
//    + البنود الموقوف اقتراطها (حالة stopped) — طلب «توقيف عملية
//    الإقتطاع» المطبوع من صفحة الطباعة يعلّم أقساط البند المعلّقة
//    كـ stopped، فلا يُرسل البند للبنك في BALAYAGE بعد ذلك.
//  - الفئة اختيارية: تقصّ القائمة على البنود في تلك الفئة.
//  - الترتيب: اللقب ثم الاسم ثم المرجع (ثبات في الملف).

import {
  eq,
  and,
  isNull,
  ne,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { app, dialog } from "electron";
import { getDb } from "../../lib/db";
import {
  contractItems,
  categories,
  customers,
  contracts,
  stores,
} from "../../../db/schema";
import {
  exportBalayage,
  type BalayageRow,
} from "../../lib/excelExport";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type { ExportNewCustomersInput } from "./debits.schema";
import { DEBITS_SERVICE_VERSION } from "./debits.version";

// جمع بنود العقود التي بدأت في الشهر المحدد على شكل صفوف BALAYAGE —
// مفصولة عن حوار الحفظ (dialog) لتُختبر في سكربتات الاختبار خارج Electron.
export function collectNewCustomersBalayageRows(
  input: ExportNewCustomersInput,
  session: Session
): BalayageRow[] {
  const db = getDb();

  // قراءة المحل (لـ CompteB/CLE الافتراضيّين للبنود بدون فئة)
  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, session.storeId))
    .limit(1)
    .all()[0];
  if (!store) {
    throw new NotFoundError("المحل غير موجود.");
  }

  const monthKey = `${input.year}-${String(input.month).padStart(2, "0")}`;

  const conditions: SQL[] = [
    eq(contractItems.storeId, session.storeId),
    isNull(contractItems.deletedAt),
    ne(contractItems.status, "cancelled"),
    // «بدأ عقده في الشهر المحدد» = ddebut داخل الشهر/السنة المطلوبين.
    // ddebut مخزّن ISO ("YYYY-MM-DD...") — strftime يقرأه مباشرة،
    // نفس أسلوب reports.service.ts وcreatedAt سابقًا.
    sql`strftime('%Y-%m', ${contractItems.ddebut}) = ${monthKey}`,
    // بند موقوف اقتراطه (له قسط بحالة stopped) لا يُرسل للبنك —
    // رسالة توقيف الاقتطاع مطبوعة لعقده فتُستبعد كل بنوده.
    sql`NOT EXISTS (
      SELECT 1 FROM installments i
      WHERE i.contract_item_id = ${contractItems.id}
        AND i.status = 'stopped'
        AND i.deleted_at IS NULL
    )`,
  ];

  // الفئة الاختيارية — تقصّ القائمة على البنود في تلك الفئة.
  if (input.categoryId != null) {
    conditions.push(eq(contractItems.categoryId, input.categoryId));
  }

  const matched = db
    .select({ item: contractItems, customer: customers })
    .from(contractItems)
    .innerJoin(
      contracts,
      and(
        eq(contractItems.contractId, contracts.id),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt),
        ne(contracts.status, "cancelled")
      )
    )
    .innerJoin(
      customers,
      and(
        eq(contracts.customerId, customers.id),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .where(and(...conditions))
    // اللقب ثم الاسم ثم المرجع — ترتيب ثابت في الملف
    .orderBy(customers.lastName, customers.firstName, contractItems.reference)
    .all();

  // CompteB/CLE = حساب الفئة المرتبطة بالبند إن وجدت — fallback حساب
  // المحل للبنود المحفوظة بدون فئة (نفس توجيه الملف السابق).
  const categoryIds = [
    ...new Set(
      matched
        .map(({ item }) => item.categoryId)
        .filter((id): id is number => id != null)
    ),
  ];
  const categoryRows =
    categoryIds.length > 0
      ? db
          .select()
          .from(categories)
          .where(inArray(categories.id, categoryIds))
          .all()
      : [];
  const categoryById = new Map(categoryRows.map((c) => [c.id, c]));

  return matched.map(({ item, customer }) => {
    const category =
      item.categoryId != null ? categoryById.get(item.categoryId) : undefined;
    return {
      customer: {
        ccp: customer.ccp,
        ccpKey: customer.ccpKey,
        lastName: customer.lastName,
        firstName: customer.firstName,
      },
      contractItem: {
        amount: item.amount,
        ddebut: item.ddebut,
        dfin: item.dfin,
        nbrEcheance: item.nbrEcheance,
        jourPrel: item.jourPrel,
        reference: item.reference,
      },
      store: category
        ? { ccp: category.ccpAccount, ccpKey: category.ccpKey }
        : { ccp: store.ccp, ccpKey: store.ccpKey },
    };
  });
}

export async function exportNewCustomersFile(
  input: ExportNewCustomersInput,
  session: Session
): Promise<{ filePath: string; rowCount: number }> {
  const rows = collectNewCustomersBalayageRows(input, session);

  if (rows.length === 0) {
    throw new BusinessRuleError(
      "لا يوجد زبائن بدأوا عقودهم خلال الشهر المحدد."
    );
  }

  // اسم الفئة في اسم الملف عند الفلترة (بتنظيف محارف غير صالحة)
  let catSuffix = "";
  if (input.categoryId != null) {
    const db = getDb();
    const category = db
      .select()
      .from(categories)
      .where(eq(categories.id, input.categoryId))
      .all()[0];
    catSuffix = `_${(category?.name ?? `CAT${input.categoryId}`).replace(
      /[\\/:*?"<>|]/g,
      "-"
    )}`;
  }

  console.log(
    `[debits.service ${DEBITS_SERVICE_VERSION}] exportNewCustomers(BALAYAGE) ${input.year}-${String(input.month).padStart(2, "0")} categoryId=${input.categoryId ?? "ALL"} → ${rows.length} صف`
  );

  // توليد الملف — نفس أعمدة ETAT BALAYAGE السابق
  const buffer = await exportBalayage({ rows, exportDate: new Date() });

  // حفظ الملف (dialog للمستخدم يختار المسار)
  const result = await dialog.showSaveDialog({
    title: "حفظ ETAT BALAYAGE",
    defaultPath: path.join(
      app.getPath("documents"),
      `ETAT_BALAYAGE_${input.month}_${input.year}${catSuffix}.xlsx`
    ),
    filters: [{ name: "Excel", extensions: ["xlsx"] }],
  });

  if (result.canceled || !result.filePath) {
    throw new BusinessRuleError("تم إلغاء التصدير.");
  }

  fs.writeFileSync(result.filePath, buffer);
  logger.info(
    `[debits] تصدير ETAT BALAYAGE (الزبائن الجدد): ${result.filePath} (${rows.length} صف)`
  );

  return { filePath: result.filePath, rowCount: rows.length };
}
