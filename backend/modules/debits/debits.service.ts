// backend/modules/debits/debits.service.ts
// وحدة debits — الملف الرئيسي (شاشة اقتطاعات الشهر).
// [مقسّم إلى ملفات] لتسهيل الصيانة، بقية الدوال في ملفات شقيقة:
//  - التصدير: collectNewCustomersBalayageRows + exportNewCustomersFile → debits.export.ts
//  - استيراد RETOUR: importRetourFile + parseRetourLine → debits.retour.ts
//  - الحالة والتقسيم: updateInstallmentStatus + split/unsplit → debits.split.ts
// وكلها تُعاد من هنا (export *) — استيراد controller والاختبارات كما هو.

import {
  eq,
  and,
  isNull,
  ne,
  count,
  or,
  sum,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "../../lib/db";
import { installments, contractItems } from "../../../db/schema";
import type { Session } from "../../lib/auth";
import type { GetMonthlyDebitsInput } from "./debits.schema";
import { DEBITS_SERVICE_VERSION } from "./debits.version";

export * from "./debits.export";
export * from "./debits.retour";
export * from "./debits.split";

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
    stopped: numOf("stopped"),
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
