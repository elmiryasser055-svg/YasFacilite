
import {
  eq,
  and,
  isNull,
  ne,
  count,
  inArray,
  or,
  sum,
  sql,
  type SQL,
} from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { app, dialog } from "electron";
import { getDb } from "../../lib/db";
import {
  installments,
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
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type {
  GetMonthlyDebitsInput,
  ExportNewCustomersInput,
  ImportRetourInput,
  SplitInstallmentInput,
  UnsplitInstallmentInput,
} from "./debits.schema";

// علامة إصدار هذه الخدمة — تُعاد مع نتيجة getMonthly وتُطبع في السجل.
// الواجهة تعرض تحذيرًا تلقائيًا إن غابت أو اختلفت القيمة (نسخة
// debits.service.ts قديمة لم تُنسخ إلى المشروع) لأن الفلترة بالفئة
// والفلترة بالحالة والبحث وتوجيه CompteB لحساب الفئة لن تعمل.
const DEBITS_SERVICE_VERSION = "v4-search-stats";

// ============================================================
// buildSearchCondition — شرط البحث بالاسم أو حساب CCP
// ============================================================
// نفس فلسفة بحث الزبائن: نص مُطبّع (فراغات مدمجة) يُقسّم إلى كلمات،
// كل كلمة يجب أن تطابق الاسم أو CCP (AND بين الكلمات، OR داخل الكلمة)
// — «ben 584» ترجع زبونًا اسمه يحوي «ben» وحسابه يحوي «584».
// 1) الاسم: LIKE غير حساس لحالة ASCII؛ نضيف lower() على الطرفين
//    ليغطي أيضًا حروف لاتينية مخزنة مختلطة. العربية غير متاثرة.
// 2) CCP: customerCcpSnapshot مخزّن بأصفار بادئة (0005848194) —
//    نقتطع الأصفار البادئة من كلمة البحث الرقمية (584 → 0005848194
//    يطابق، و0005848194 بعد الاقتطاع = 584 يطابق أيضًا).
// 3) تهريب محارف LIKE الخاصة (\ % _) حتى لا يتصرف البحث كنمط wildcard.
function escapeLike(token: string): string {
  return token.replace(/[\\%_]/g, "\\$&");
}

function buildSearchCondition(rawSearch: string | undefined): SQL | undefined {
  const normalized = (rawSearch ?? "").trim().replace(/\s+/g, " ");
  if (!normalized) return undefined;
  const tokens = normalized.split(" ");
  const tokenConditions = tokens.map((token) => {
    // اسم الزبون (snapshot واحد يدمج الاسم واللقب) — lower() على الطرفين
    const nameMatch = sql`lower(${installments.customerNameSnapshot}) LIKE ${`%${escapeLike(token.toLowerCase())}%`} ESCAPE '\\'`;
    // حساب CCP — للأرقام نقتطع الأصفار البادئة قبل المطابقة
    const ccpToken = /^\d+$/.test(token) ? token.replace(/^0+/, "") || "0" : token;
    const ccpMatch = sql`${installments.customerCcpSnapshot} LIKE ${`%${escapeLike(ccpToken)}%`} ESCAPE '\\'`;
    return or(nameMatch, ccpMatch) as SQL;
  });
  return and(...tokenConditions) as SQL;
}

// ============================================================
// getMonthly — شاشة اقتطاعات الشهر
// ============================================================
// الفلترة: store + الشهر/السنة (+ الفئة اختياريًا عبر JOIN مع
// contract_items.categoryId) (+ حالة الاقتطاع اختياريًا على
// installments.status) (+ بحث نصي اختياري بالاسم أو حساب CCP).
// الفئات تُسجل في قاعدة البيانات —
// لا فلترة باليوم (10/30): كل أقساط الشهر تظهر افتراضيًا.
// [تقسيم الاقتطاع] نستبعد الأصول المقسّمة (status="split") —
// أجزاؤها تظهر مكانها كسطور مستقلة. الأصل نفسه يبقى في قاعدة
// البيانات كسجل مرجعي (مبلغه الأصلي 8000) ويُستعاد عند إلغاء التقسيم.
// [إحصائيات كاملة] stats تُحسب server-side فوق كل الصفوف المطابقة
// (وليس صفحة الـ pageSize الحالية) — بطاقات الشاشة تعرض الأرقام
// الحقيقية للشهر مهما كان حجم البيانات، وتتأثر بالبحث والفلاتر
// فتبقى متسقة مع ما يراه المستخدم.

export async function getMonthlyDebits(
  input: GetMonthlyDebitsInput,
  session: Session
) {
  const db = getDb();

  // فلترة الفئة عبر البند المرتبط بالقسط (contract_items.categoryId) —
  // الشرط يُضاف فقط عند إرسال الفلتر (نفس أسلوب reports.service).
  const itemJoin = and(
    eq(installments.contractItemId, contractItems.id),
    eq(contractItems.storeId, session.storeId),
    isNull(contractItems.deletedAt)
  );
  const conditions = [
    eq(installments.storeId, session.storeId),
    eq(installments.dueMonth, input.month),
    eq(installments.dueYear, input.year),
    ne(installments.status, "split"),
  ];
  if (input.categoryId != null) {
    conditions.push(eq(contractItems.categoryId, input.categoryId));
  }
  // فلتر حالة الاقتطاع — يُضاف فقط عند إرسال الفلتر. القيم المسموحة
  // محددة في getMonthlyDebitsSchema ("split" غير مقبول — مستبعد
  // دائمًا بالشرط ne أعلاه، فلا يمكن فلترته أصلًا).
  if (input.status != null) {
    conditions.push(eq(installments.status, input.status));
  }
  // بحث بالاسم أو CCP — شرط واحد يُضاف فوق كل الفلاتر
  const searchCondition = buildSearchCondition(input.search);
  if (searchCondition) {
    conditions.push(searchCondition);
  }
  const whereClause = and(...conditions);

  const [rows, statusGroups] = await Promise.all([
    db
      .select({ installment: installments })
      .from(installments)
      .innerJoin(contractItems, itemJoin)
      .where(whereClause)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize)
      // ترتيب ثانوي بالمرجع: أجزاء التقسيم (-1، -2...) تظهر متجاورة
      .orderBy(installments.customerNameSnapshot, installments.reference)
      .all(),
    // الإحصائيات: group by status فوق كل الصفوف المطابقة (بلا limit/offset)
    // — عدّاد لكل حالة + مجموع المبالغ. SQLite يعيد sum() كنص أو null.
    db
      .select({
        status: installments.status,
        cnt: count(),
        amountSum: sum(installments.amount),
      })
      .from(installments)
      .innerJoin(contractItems, itemJoin)
      .where(whereClause)
      .groupBy(installments.status)
      .all(),
  ]);

  // تفكيك مجموعات الحالة إلى كائن الإحصائيات المتوقع في الواجهة
  const groupOf = (status: string) =>
    statusGroups.find((g) => g.status === status);
  const numOf = (status: string) => groupOf(status)?.cnt ?? 0;
  const total = statusGroups.reduce((acc, g) => acc + g.cnt, 0);
  const stats = {
    total,
    totalAmount: statusGroups.reduce((acc, g) => {
      return acc + (g.amountSum == null ? 0 : Number(g.amountSum));
    }, 0),
    pending: numOf("pending"),
    deducted: numOf("deducted"),
    rejected: numOf("rejected"),
    opposition: numOf("opposition"),
    accountClosed: numOf("account_closed"),
    manualPaid: numOf("manual_paid"),
  };

  // سجل تشخيصي (يظهر في الطرفية عند تشغيل التطبيق): يثبت أن نسخة الخدمة
  // الجديدة تعمل ويعرض الفلاتر المستلمة وعدد النتائج. ظهور categoryId=ALL
  // رغم اختيار فئة أو status=ALL رغم اختيار حالة أو search=ALL رغم كتابة
  // نص بحث يعني أن الطلب لم يصل من الواجهة (أو أن البنود محفوظة بدون فئة)؛
  // وعدم ظهور السطر إطلاقًا يعني أن نسخة debits.service.ts لديك قديمة.
  console.log(
    `[debits.service ${DEBITS_SERVICE_VERSION}] getMonthly month=${input.month}/${input.year} categoryId=${input.categoryId ?? "ALL"} status=${input.status ?? "ALL"} search=${input.search ? `"${input.search}"` : "ALL"} → ${total} قسط`
  );

  return {
    items: rows.map((r) => r.installment),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
    stats,
    serviceVersion: DEBITS_SERVICE_VERSION,
  };
}

// ============================================================
// exportNewCustomers — تصدير ETAT BALAYAGE للزبائن الجدد بصيغة xlsx
// ============================================================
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
//  - الفئة اختيارية: تقصّ القائمة على البنود في تلك الفئة.
//  - الترتيب: اللقب ثم الاسم ثم المرجع (ثبات في الملف).

// جمع بنود العقود التي بدأت في الشهر المحدد على شكل صفوف BALAYAGE —
// مفصولة عن حوار الحفظ (dialog) لتُختبر في سكربتات الاختبار خارج Electron.
export function collectNewCustomersBalayageRows(
  input: ExportNewCustomersInput,
  session: Session
): BalayageRow[] {
  const db = getDb();

  // قراءة المحل (لـ CompteB/CLE الافتراضيين للبنود بدون فئة)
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
