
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
  stores,
  contracts,
} from "../../../db/schema";
import { exportBalayage } from "../../lib/excelExport";
import { logChange, generateUuid } from "../../lib/sync";
import { NotFoundError, BusinessRuleError } from "../../middleware/errors";
import { logger } from "../../lib/logger";
import type { Session } from "../../lib/auth";
import type {
  GetMonthlyDebitsInput,
  ExportBalayageInput,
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
// exportBalayage — تصدير ETAT BALAYAGE بصيغة xlsx
// ============================================================
// [تقسيم الاقتطاع] المبلغ والمرجع يُقرآن الآن من سجل القسط نفسه
// (installments.amount / installments.reference) بدل contract_items:
//  - للقسط العادي: القيمتان متطابقتان مع البند (denormalized عند الإنشاء
//    والبند لا يُعدَّل في v1) — لا تغيير في المخرجات.
//  - لأجزاء التقسيم: كل جزء يُصدَّر بسطر مستقل بمبلغه (2000) ومرجعه
//    الملوّن (FP...-1، FP...-2...) — وهذا هو جوهر الميزة.
// الأصل المقسّم (status="split") مستبعد تلقائيًا بفلتر status="pending".

export async function exportBalayageFile(
  input: ExportBalayageInput,
  session: Session
): Promise<{ filePath: string; rowCount: number }> {
  const db = getDb();

  // قراءة المحل (لـ CompteB + CLE في كل صف — ثابت لكل صفوف المحل)
  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, session.storeId))
    .limit(1)
    .all()[0];

  if (!store) {
    throw new NotFoundError("المحل غير موجود.");
  }

  // 🔧 إصلاح حرج #1: مصدر البيانات = installments المفلترة بـ dueMonth/dueYear.
  //
  // قبل الإصلاح: كان الفلتر على contract_items بـ strftime('%m'/'%Y', ddebut)،
  // أي "كل البنود التي بدأت في هذا الشهر". هذا يجعل BALAYAGE للشهر N يحوي
  // فقط العقود الجديدة في الشهر N، ويفقد كل الأقساط المستحقة لعقود سابقة
  // (الشهر الثاني والثالث... لكل عقد). الدورة الشهرية تنكسر بعد الشهر الأول.
  //
  // بعد الإصلاح: الفلتر على installments بـ dueMonth + dueYear + الفئة
  // (اختياري — عبر contract_items.categoryId) + status = "pending" —
  // أي "كل الأقساط المستحقة هذا الشهر ولم تُعالج بعد".
  // هذا ما يُرسل فعلاً لـ Algérie Poste كل شهر.
  //
  // JOIN واحد مع contract_items (لبيانات البند: ddebut, dfin, nbrEcheance)
  // ومع customers (لـ NOM/PRENOM المنفصلين — snapshots في installments تدمج
  // الاسم واللقب في حقل واحد فلا تكفي للأعمدة المنفصلة). يحل أيضًا مشكلة
  // N+1 queries في التنفيذ القديم.
  //
  // ملاحظة حول status = "pending": نُصدِّر فقط الأقساط التي لم تُعالج بعد.
  // الأقساط المقتطعة (deducted) أو المدفوعة يدويًا (manual_paid) استُخرجت
  // بالفعل من RETOUR سابق أو دُفعت نقدًا، فلا تُعاد لـ Algérie Poste.
  // المرفوضة (rejected/opposition/account_closed) تُعالج في شاشة المرفوضين
  // (P1 #15) ولا تُعاد في BALAYAGE في v1.0.
  const matched = db
    .select({
      installment: installments,
      item: contractItems,
      customer: customers,
    })
    .from(installments)
    .innerJoin(
      contractItems,
      and(
        eq(installments.contractItemId, contractItems.id),
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt)
      )
    )
    .innerJoin(
      customers,
      and(
        eq(installments.customerId, customers.id),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.dueMonth, input.month),
        eq(installments.dueYear, input.year),
        eq(installments.status, "pending"),
        // فلتر الفئة اختياري — عبر البند المرتبط بالقسط
        ...(input.categoryId != null
          ? [eq(contractItems.categoryId, input.categoryId)]
          : [])
      )
    )
    // أجزاء التقسيم تظهر متجاورة وبترتيبها الملوّن في ملف BALAYAGE
    .orderBy(installments.customerNameSnapshot, installments.reference)
    .all();

  if (matched.length === 0) {
    throw new BusinessRuleError(
      "لا توجد أقساط مستحقة مطابقة لهذا الشهر."
    );
  }

  // جلب فئات البنود المشاركة من قاعدة البيانات — لتوجيه CompteB/CLE
  // إلى حساب الفئة التي حُفظ بها العقد (fallback: حساب المحل للبنود
  // بدون فئة).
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

  // عدّاد توجيه CompteB: كم صفًا وُجِّه لحساب الفئة وكم صفًا بقي على
  // حساب المحل (بنود محفوظة بدون فئة) — يُطبع في السجل للتشخيص.
  let routedCount = 0;
  let storeCount = 0;

  // بناء صفوف التصدير — كل قسط مستحق = صف واحد في ETAT BALAYAGE.
  // [تقسيم الاقتطاع] القسط المقسّم ينتج عدة صفوف (جزء = سطر) بمبلغ
  // الجزء ومرجعه الملوّن، والمجموع يبقى مطابقًا للخطة الأصلية.
  const rows = matched.map(({ installment, item, customer }) => {
    // CompteB/CLE = حساب الفئة المرتبطة بالبند إن وجدت — excelExport
    // يكتب حقل store كما هو في العمودين 6/7 (CompteB/CLE).
    const category =
      item.categoryId != null ? categoryById.get(item.categoryId) : undefined;
    const compteB = category
      ? { ccp: category.ccpAccount, ccpKey: category.ccpKey }
      : { ccp: store.ccp, ccpKey: store.ccpKey };
    if (category) {
      routedCount++;
    } else {
      storeCount++;
    }
    return {
      customer: {
        ccp: customer.ccp,
        ccpKey: customer.ccpKey,
        lastName: customer.lastName,
        firstName: customer.firstName,
      },
      contractItem: {
        // مبلغ ومرجع القسط نفسه (وليس البند) — متطابقان للقسط العادي،
        // ومخصصان للجزء (2000 + FP...-N) عند التقسيم.
        amount: installment.amount,
        ddebut: item.ddebut,
        dfin: item.dfin,
        nbrEcheance: item.nbrEcheance,
        jourPrel: item.jourPrel,
        reference: installment.reference,
      },
      store: compteB,
    };
  });

  // سجل تشخيصي — إن كان "من الفئة: 0" فكل البنود المشاركة محفوظة بدون
  // فئة (لهذا ظهر حساب المحل في CompteB)؛ وعدم ظهور السطر إطلاقًا يعني
  // أن نسخة debits.service.ts لديك قديمة.
  console.log(
    `[debits.service ${DEBITS_SERVICE_VERSION}] exportBalayage categoryId=${input.categoryId ?? "ALL"} → ${matched.length} صف | CompteB: ${routedCount} من الفئة، ${storeCount} من المحل`
  );

  // تصدير
  const buffer = await exportBalayage({
    rows,
    exportDate: new Date(),
  });

  // حفظ الملف (dialog للمستخدم يختار المسار)
  // مع فلتر الفئة: اسم الفئة في اسم الملف (بتنظيف محارف غير صالحة)؛
  // بدون الفلتر: كل الفئات.
  const catSuffix =
    input.categoryId != null
      ? `_${(categoryById.get(input.categoryId)?.name ?? `CAT${input.categoryId}`).replace(/[\\/:*?"<>|]/g, "-")}`
      : "";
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
  logger.info(`[debits] تصدير BALAYAGE: ${result.filePath} (${rows.length} صف)`);

  return { filePath: result.filePath, rowCount: rows.length };
}

// ============================================================
// importRetour — استيراد ملف RETOUR ومطابقة الأقساط
// ============================================================
// [تقسيم الاقتطاع] المطابقة بالكومبو الثلاثي (CCP + Amount + Month/Year)
// لا تزال أساسها، لكن مع استهلاك واحد لواحد لأجزاء التقسيم:
// أجزاء القسط الواحد تتطابق جميعها مع نفس سطر RETOUR (نفس CCP والمبلغ
// والشهر)، فلو أبقينا سلوك "حدّث كل المطابقات" لأدى سطر RETOUR واحد
// إلى اقتطاع الأجزاء الأربعة معًا. الآن: إذا كان أحد المطابقات جزء
// تقسيم نستهلك جزءًا واحدًا فقط (الأدنى splitIndex أولًا)، وبقية
// أسطر RETOUR المكررة تستهلك أجزاء متتالية.

export async function importRetourFile(
  input: ImportRetourInput,
  session: Session
) {
  const db = getDb();

  // قراءة الملف
  if (!fs.existsSync(input.filePath)) {
    throw new NotFoundError("ملف RETOUR غير موجود.");
  }

  const content = fs.readFileSync(input.filePath, "utf-8");
  // الحد الأدنى 61 حرفًا: CCP (10) + Name (27) + Amount (14) + Date (10).
  // هذا يسمح بمرور أسطر 81 و 83 (التي كان يرفضها parseRetourLine القديم)
  // إلى المعالجة. Reference اختياري — يُقبَل من الموضع 71 حتى نهاية السطر.
  const lines = content.split("\n").filter((l) => l.trim().length >= 61);

  const result = {
    matched: 0,
    deducted: 0,
    accountClosed: 0,
    opposition: 0,
    rejected: 0,
    unmatched: 0,
    parseErrors: 0,
    // تفاصيل كل قسط مُحدَّث — تُعرض في نافذة ملخص الاستيراد
    // (الزبائن المقتطع منهم + الحالات التي تحتاج متابعة).
    customers: [] as Array<{
      installmentId: number;
      customerName: string;
      customerCcp: string;
      customerCcpKey: string;
      amount: number;
      dueDate: string;
      reference: string;
      status: "deducted" | "account_closed" | "opposition" | "rejected";
      splitIndex?: number;
      splitTotal?: number;
      processedDate: string;
    }>,
  };

  // نسخة احتياطية قبل الاستيراد
  const { backupDatabase } = await import("../../lib/backup");
  const dbPath = process.env.DB_PATH || "";
  if (dbPath) {
    backupDatabase(dbPath, "before-retour-import");
  }

  for (const line of lines) {
    const parsed = parseRetourLine(line);
    if (!parsed) {
      result.parseErrors++;
      continue;
    }

    // المطابقة بالكومبو الثلاثي: CCP + Amount + Month/Year
    // (القسم 7.5 — اكتشاف حرج 2: مراجع RETOUR لا تطابق ETAT BALAYAGE،
    // فلا تطابق بالمرجع. Reference في RETOUR يُخزَّن للمرجعية فقط).
    const pendingInstallments = db
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.storeId, session.storeId),
          eq(installments.customerCcpSnapshot, parsed.ccp),
          eq(installments.amount, parsed.amount),
          eq(installments.dueMonth, parsed.month),
          eq(installments.dueYear, parsed.year),
          eq(installments.status, "pending")
        )
      )
      .all();

    if (pendingInstallments.length === 0) {
      result.unmatched++;
      continue;
    }

    // [تقسيم الاقتطاع] استهلاك واحد لواحد لأجزاء التقسيم.
    // إذا كان أحد المطابقات جزء تقسيم → نحدّث جزءًا واحدًا فقط لكل سطر
    // (الأدنى splitIndex ثم الأدنى id)، فأسطر RETOUR المتكررة تستهلك
    // الأجزاء تباعًا. المطابقات العادية (بلا تقسيم) تبقى على السلوك القديم.
    const partMatches = pendingInstallments.filter(
      (i) => i.splitParentId != null
    );
    const targets =
      partMatches.length > 0
        ? [
            partMatches.sort(
              (a, b) =>
                (a.splitIndex ?? 0) - (b.splitIndex ?? 0) || a.id - b.id
            )[0],
          ]
        : pendingInstallments;

    // إذا تطابق عدة أقساط (نفس CCP + مبلغ + شهر):
    // - إذا كلها نفس الحالة → حدّثها جميعًا
    // - إذا حالات مختلفة → علّمها للمراجعة (نحدّث بالحالة الأكثر شيوعًا)
    for (const inst of targets) {
      db.update(installments)
        .set({
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
          processedDate: parsed.dateStr,
          updatedAt: new Date().toISOString(),
          version: inst.version + 1,
        })
        .where(eq(installments.id, inst.id))
        .run();

      logChange({
        tx: db,
        uuid: inst.uuid,
        tableName: "installments",
        operation: "update",
        data: {
          ...inst,
          status: parsed.status,
          posteReference: parsed.reference,
          processedAt: new Date().toISOString(),
        },
        session,
      });

      result.matched++;
      // بيانات القسط المُحدَّث للعرض التفصيلي في نافذة الملخص — من
      // الـ snapshots المحفوظة على القسط (نفسها التي تعرضها القائمة).
      result.customers.push({
        installmentId: inst.id,
        customerName: inst.customerNameSnapshot,
        customerCcp: inst.customerCcpSnapshot,
        customerCcpKey: inst.customerCcpKeySnapshot,
        amount: inst.amount,
        dueDate: inst.dueDate,
        reference: inst.reference,
        status: parsed.status,
        splitIndex: inst.splitIndex ?? undefined,
        splitTotal: inst.splitTotal ?? undefined,
        processedDate: parsed.dateStr,
      });
      switch (parsed.status) {
        case "deducted":
          result.deducted++;
          break;
        case "account_closed":
          result.accountClosed++;
          break;
        case "opposition":
          result.opposition++;
          break;
        case "rejected":
          result.rejected++;
          break;
      }
    }
  }

  logger.info(
    `[debits] استيراد RETOUR: matched=${result.matched}, unmatched=${result.unmatched}, errors=${result.parseErrors}`
  );

  return result;
}

// ============================================================
// parseRetourLine — تحليل سطر RETOUR (متسامح مع أطوال 81/82/83)
// ============================================================

interface ParsedRetourLine {
  ccp: string;
  amount: number;
  month: number;
  year: number;
  dateStr: string;
  reference: string;
  status: "deducted" | "account_closed" | "opposition" | "rejected";
}

// حرف الحالة في ملف RETOUR (الموضع 71 بالعدّ من الصفر)
const RETOUR_STATUS_MAP: Record<string, ParsedRetourLine["status"]> = {
  "0": "deducted",       // مقتطع
  "1": "rejected",       // مرفوض بعد انتهاء فترة المسح
  "2": "opposition",     // حساب في حالة معارضة
  "5": "account_closed", // حساب مغلق
};

// ============================================================
// parseRetourLine — تحليل سطر RETOUR بحسب الأعمدة الثابتة
// ============================================================
// البنية (بالعدّ من الصفر):
//   [0:10]   CCP الزبون (10 أرقام)
//   [10:37]  الاسم (27)
//   [37:51]  المبلغ (14: 11 صحيح + نقطة + 2 عشري)
//   [51:61]  تاريخ الاقتطاع dd/mm/yyyy (10)
//   [61:71]  CCP المؤسسة (10) — غير مستخدم في المطابقة
//   [71]     حالة الاقتطاع: 0 / 1 / 2 / 5
//   [72:74]  عدد أيام المسح (2)
//   [74:]    المرجع (حتى 20 حرفًا، متغيّر الطول)
function parseRetourLine(rawLine: string): ParsedRetourLine | null {
  const line = rawLine.replace(/\r$/, "");

  // الحد الأدنى: حتى حرف الحالة ورقمي أيام المسح (74 حرفًا)
  if (line.length < 74) return null;

  const ccp = line.substring(0, 10).trim();
  const amountStr = line.substring(37, 51).trim();
  const dateStr = line.substring(51, 61).trim();
  const statusChar = line.charAt(71);
  const reference = line.substring(74).trim();

  // CCP: 10 أرقام
  if (!/^\d{10}$/.test(ccp)) return null;

  // المبلغ
  const amount = parseFloat(amountStr);
  if (isNaN(amount)) return null;

  // التاريخ dd/mm/yyyy
  const dateParts = dateStr.split("/");
  if (dateParts.length !== 3) return null;

  const day = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10);
  const year = parseInt(dateParts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  if (day < 1 || day > 31) return null;
  if (month < 1 || month > 12) return null;

  // الحالة: من الحرف في الموضع 71، وأي قيمة أخرى تُعدّ خطأ تحليل
  const status = RETOUR_STATUS_MAP[statusChar];
  if (!status) return null;

  return { ccp, amount, month, year, dateStr, reference, status };
}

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