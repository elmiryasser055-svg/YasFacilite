
import { eq, and, isNull, ne, inArray, gte, sql, count } from "drizzle-orm";
import { subMonths } from "date-fns";
import { z } from "zod";
import { getDb } from "../../lib/db";
import {
  contractItems,
  installments,
  contracts,
  customers,
} from "../../../db/schema";
import { requirePermission } from "../../middleware/ipcAuthorize";
import { requireAuth } from "../../middleware/ipcAuthGuard";
import { withValidation } from "../../middleware/ipcValidate";
import { toIso } from "../../lib/dateUtils";
import type { Session } from "../../lib/auth";

// ============================================================
// Helpers
// ============================================================

const COLLECTED_STATUSES = ["deducted", "manual_paid"];

function isCollected(status: string): boolean {
  return COLLECTED_STATUSES.includes(status);
}

function rate(collected: number, due: number): number {
  return due > 0 ? (collected / due) * 100 : 0;
}

function sumBy<T>(rows: T[], pick: (r: T) => number): number {
  return rows.reduce((s, r) => s + pick(r), 0);
}

function hasCostView(session: Session): boolean {
  return session.role === "owner" || session.permissions.includes("reports.costView");
}

// ============================================================
// getProfitReport — تقرير الأرباح السنوي (سلوك أصلي محفوظ)
// ============================================================
// ملاحظة: الفلترة على createdAt (تاريخ إنشاء سجل البند). الأدق تجاريًا
// ddebut (تاريخ أول اقتطاع) — إن أردتم التبديل، غيّروا sql strftime إلى
// contractItems.ddebut (ISO date يبدأ بالسنة مباشرةً):
//   sql`substr(${contractItems.ddebut}, 1, 4) = ${yearStr}`

const profitReportSchema = z.object({
  year: z.number().int().min(2020).max(2099),
});

export async function getProfitReport(year: number, session: Session) {
  const db = getDb();
  const yearStr = String(year);

  const items = db
    .select({
      productName: contractItems.productNameSnapshot,
      sellingPrice: contractItems.sellingPrice,
      costPrice: contractItems.productCostPriceSnapshot,
      profit: sql<number>`${contractItems.sellingPrice} - COALESCE(${contractItems.productCostPriceSnapshot}, 0)`,
      date: contractItems.createdAt,
    })
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .all();

  const totalRevenue = items.reduce((sum, i) => sum + i.sellingPrice, 0);
  const totalCost = items.reduce((sum, i) => sum + (i.costPrice ?? 0), 0);
  const totalProfit = totalRevenue - totalCost;

  return { totalRevenue, totalCost, totalProfit, items };
}

// ============================================================
// getMonthlySummary — ملخص التحصيل الشهري (موسّع)
// ============================================================
// تغييرات عن النسخة السابقة (انظر README قبل الدمج):
//   1) استبعاد status="split" — كان يكرّر مبالغ الأقساط المقسّمة.
//   2) totalRejected أصبح مبلغًا (كان عددًا) — العدد الآن rejectedCount.
//   3) إضافة: totalDue / collected / collectionRate / statuses[] /
//      jourPrelBreakdown (J10 و J30 منفصلين).
//   4) استبعاد الأقساط المحذوفة (deletedAt) — اتساقًا مع بقية التقارير
//      (المتأخرات حسب الزبون والمتوقفون عن الدفع تستبعدها أصلًا).

const monthlySummarySchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
});

export async function getMonthlySummary(
  month: number,
  year: number,
  session: Session
) {
  const db = getDb();

  const rows = db
    .select({
      status: installments.status,
      amount: installments.amount,
      jourPrel: installments.jourPrel,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.dueMonth, month),
        eq(installments.dueYear, year),
        ne(installments.status, "split"),
        isNull(installments.deletedAt) // القسط المحذوف لا يُحسب في الملخص
      )
    )
    .all();

  const amountOf = (st: string) =>
    sumBy(
      rows.filter((r) => r.status === st),
      (r) => r.amount
    );
  const countOf = (st: string) => rows.filter((r) => r.status === st).length;

  const totalDue = sumBy(rows, (r) => r.amount);
  const collected = sumBy(
    rows.filter((r) => isCollected(r.status)),
    (r) => r.amount
  );

  // تفصيل الحالات — للقائمة والرسم في الصفحة (الترتيب النهائي في الواجهة)
  const statusKeys = [
    "pending",
    "deducted",
    "manual_paid",
    "rejected",
    "opposition",
    "account_closed",
    "stopped",
  ];
  const statuses = statusKeys.map((st) => ({
    status: st,
    count: countOf(st),
    amount: amountOf(st),
  }));

  // تفصيل فئة الاقتطاع — يكشف إن كانت فئة (J10/J30) أضعف من الأخرى
  const jourPrelBreakdown = [10, 30]
    .map((jp) => {
      const jr = rows.filter((r) => r.jourPrel === jp);
      const due = sumBy(jr, (r) => r.amount);
      const col = sumBy(
        jr.filter((r) => isCollected(r.status)),
        (r) => r.amount
      );
      return {
        jourPrel: jp as 10 | 30,
        totalDue: due,
        collected: col,
        collectionRate: rate(col, due),
        count: jr.length,
      };
    })
    .filter((b) => b.count > 0);

  return {
    totalDue,
    collected,
    collectionRate: rate(collected, totalDue),
    totalDeducted: amountOf("deducted"),
    manualPaid: amountOf("manual_paid"),
    totalRejected: amountOf("rejected"), // مبلغ — العدد في rejectedCount
    rejectedCount: countOf("rejected"),
    opposition: amountOf("opposition"),
    accountClosed: amountOf("account_closed"),
    pending: amountOf("pending"),
    pendingCount: countOf("pending"),
    totalCount: rows.length,
    totalAmount: totalDue, // توافقًا مع الواجهة القديمة
    statuses,
    jourPrelBreakdown,
  };
}

// ============================================================
// getYearTrend — اتجاه 12 شهرًا: مستحق مقابل محصّل
// ============================================================
// الغرض: كشف فورًا أي شهر ضعف فيه التحصيل، ومقارنة الدورة عبر السنة.
// الأشهر بلا أقساط تُعاد بأصفار حتى يبقى الرسم مستمرًا 1..12.
// الأقساط المحذوفة (deletedAt) مستبعدة — اتساقًا مع الملخص الشهري.

const yearTrendSchema = z.object({
  year: z.number().int().min(2020).max(2099),
});

export async function getYearTrend(year: number, session: Session) {
  const db = getDb();

  const rows = db
    .select({
      dueMonth: installments.dueMonth,
      status: installments.status,
      amount: installments.amount,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        eq(installments.dueYear, year),
        ne(installments.status, "split"),
        isNull(installments.deletedAt) // القسط المحذوف لا يُحسب في الاتجاه
      )
    )
    .all();

  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const mr = rows.filter((r) => r.dueMonth === m);
    const due = sumBy(mr, (r) => r.amount);
    const col = sumBy(
      mr.filter((r) => isCollected(r.status)),
      (r) => r.amount
    );
    const pend = sumBy(
      mr.filter((r) => r.status === "pending"),
      (r) => r.amount
    );
    return {
      month: m,
      totalDue: due,
      collected: col,
      pending: pend,
      collectionRate: rate(col, due),
    };
  });

  return { year, months };
}

// ============================================================
// getOutstandingReport — المتأخرات وأعمارها
// ============================================================
// تعريف «المتأخر» موحّد مع «المتأخرات حسب الزبون» و«المتوقفون عن
// الدفع»: كل قسط غير محصّل (pending / rejected / opposition /
// account_closed / stopped) فات تاريخ استحقاقه — بلا أقساط محذوفة ولا split.
// كان التعريف القديم «pending فقط»، فكانت بطاقة «متأخرات فات
// استحقاقها» أصغر من مجموع جدول الزبائن في التبويب نفسه — تعارض
// أرقام واضح للمستخدم، أُصلح هنا بتوحيد الحالات الأربع.
// البطاقات الثلاث متفريقلة (كل قسط يظهر في بطاقة واحدة فقط):
//   - overdue: غير محصّل فات استحقاقه (الحالات الأربع + stopped)
//   - dueThisMonth: معلّق لم يحن اقتطاعه بعد وسيُقتطع في بقية الشهر
//   - upcoming: معلّق استحقاقه في الأشهر اللاحقة
// (القديم: dueThisMonth كانت تشمل المتأخر داخل الشهر الحالي، و
//  upcoming تشمل بقية الشهر الحالي — فالقسط الواحد يُحسب مرتين.)
// أعمار المتأخرات: 1-30 / 31-60 / 61-90 / +90 يومًا من تاريخ الاستحقاق.
// المقارنة نصية على ISO (yyyy-mm-dd) — التخزين بهذه الصيغة فالترتيب صحيح.

export async function getOutstandingReport(session: Session) {
  const db = getDb();
  const todayIso = toIso(new Date());
  const now = new Date();
  const nowMonth = now.getMonth() + 1;
  const nowYear = now.getFullYear();
  // منتصف ليل اليوم المحلي — لتفادي انزياح UTC في حساب أيام التأخير
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();

  const rows = db
    .select({
      status: installments.status,
      amount: installments.amount,
      dueDate: installments.dueDate,
      dueMonth: installments.dueMonth,
      dueYear: installments.dueYear,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        // نفس حالات «غير المحصّل» في المتأخرات حسب الزبون والمتوقفين عن الدفع
        // — مع stopped (متوقفة): توقيف الاقتطاع لا يلغي الدين، فتبقى
        // أقساطه مرئية في المتأخرات لحسابه يدويًا.
        inArray(installments.status, [
          "pending",
          "rejected",
          "opposition",
          "account_closed",
          "stopped",
        ]),
        isNull(installments.deletedAt) // القسط المحذوف لا يُحسب متأخرًا
      )
    )
    .all();

  const overdue = rows.filter((r) => r.dueDate < todayIso);
  const dueThisMonth = rows.filter(
    (r) =>
      r.status === "pending" &&
      r.dueDate >= todayIso &&
      r.dueMonth === nowMonth &&
      r.dueYear === nowYear
  );
  const upcoming = rows.filter(
    (r) =>
      r.status === "pending" &&
      r.dueDate >= todayIso &&
      !(r.dueMonth === nowMonth && r.dueYear === nowYear)
  );
  // ملاحظة: rejected/opposition/account_closed/stopped بتاريخ مستحق مستقبلي لا
  // تظهر عمليًا (فشل الاقتطاع يلي الاستحقاق) — إن ظهرت فالقسط متأخر
  // منطقيًا ولن يُحتسب في أي بطاقة، وهو حال حدّي مقبول.

  const buckets = [
    { bucket: "1-30" as const, min: 1, max: 30 },
    { bucket: "31-60" as const, min: 31, max: 60 },
    { bucket: "61-90" as const, min: 61, max: 90 },
    { bucket: "90+" as const, min: 91, max: Number.POSITIVE_INFINITY },
  ];

  const aging = buckets.map((b) => {
    const br = overdue.filter((r) => {
      const dueMs = new Date(`${r.dueDate}T00:00:00`).getTime();
      const daysLate = Math.floor((todayMs - dueMs) / (24 * 60 * 60 * 1000));
      return daysLate >= b.min && daysLate <= b.max;
    });
    return {
      bucket: b.bucket,
      count: br.length,
      amount: sumBy(br, (r) => r.amount),
    };
  });

  return {
    overdueAmount: sumBy(overdue, (r) => r.amount),
    overdueCount: overdue.length,
    dueThisMonthAmount: sumBy(dueThisMonth, (r) => r.amount),
    dueThisMonthCount: dueThisMonth.length,
    upcomingAmount: sumBy(upcoming, (r) => r.amount),
    upcomingCount: upcoming.length,
    aging,
  };
}

// ============================================================
// getRiskCustomers — زبائن الخطر
// ============================================================
// زبائن تكرر لديهم rejected / opposition / account_closed خلال آخر N أشهر.
// المطابقة من installments مباشرةً عبر snapshots (customerNameSnapshot /
// customerCcpSnapshot) — بلا JOIN تقيل، وزبون محذوف يبقى ظاهرًا في التقرير.
// الأقساط المحذوفة (deletedAt) مستبعدة — اتساقًا مع بقية التقارير.
// الترتيب حسب إجمالي مبالغ المشاكل تنازليًا.

const riskCustomersSchema = z.object({
  months: z.number().int().min(1).max(24).default(3),
  limit: z.number().int().min(1).max(100).default(50),
});

export async function getRiskCustomers(
  months: number,
  limit: number,
  session: Session
) {
  const db = getDb();
  const cutoff = toIso(subMonths(new Date(), months));

  const rows = db
    .select({
      customerId: installments.customerId,
      name: installments.customerNameSnapshot,
      ccp: installments.customerCcpSnapshot,
      status: installments.status,
      amount: installments.amount,
      processedDate: installments.processedDate,
      dueDate: installments.dueDate,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        inArray(installments.status, [
          "rejected",
          "opposition",
          "account_closed",
        ]),
        gte(installments.dueDate, cutoff),
        isNull(installments.deletedAt) // القسط المحذوف ليس مشكلة قائمة
      )
    )
    .all();

  interface RiskAgg {
    customerId: number;
    name: string;
    ccp: string;
    rejectedCount: number;
    oppositionCount: number;
    accountClosedCount: number;
    totalAmount: number;
    lastIssueDate: string | null;
  }

  const grouped = new Map<number, RiskAgg>();
  for (const r of rows) {
    const g =
      grouped.get(r.customerId) ??
      ({
        customerId: r.customerId,
        name: r.name,
        ccp: r.ccp,
        rejectedCount: 0,
        oppositionCount: 0,
        accountClosedCount: 0,
        totalAmount: 0,
        lastIssueDate: null,
      } as RiskAgg);

    if (r.status === "rejected") g.rejectedCount++;
    else if (r.status === "opposition") g.oppositionCount++;
    else if (r.status === "account_closed") g.accountClosedCount++;

    g.totalAmount += r.amount;
    // تاريخ المشكلة الأحدث: تاريخ RETOUR إن توفر، وإلا تاريخ الاستحقاق
    const issueDate = r.processedDate ?? r.dueDate;
    if (issueDate && (!g.lastIssueDate || issueDate > g.lastIssueDate)) {
      g.lastIssueDate = issueDate;
    }

    grouped.set(r.customerId, g);
  }

  const items = Array.from(grouped.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, limit);

  return { months, items };
}

// ============================================================
// getTopProducts — الأجهزة الأكثر مبيعًا
// ============================================================
// تجميع contract_items حسب productNameSnapshot للسنة المحددة.
// totalCost/totalProfit تُعاد null لمن لا يملك reports.costView —
// حتى لو استدعى القناة يدويًا من الـ console، البيانات لا تصل أصلًا.

const topSchema = z.object({
  year: z.number().int().min(2020).max(2099),
  limit: z.number().int().min(1).max(50).default(10),
});

export async function getTopProducts(
  year: number,
  limit: number,
  session: Session,
  includeCost: boolean
) {
  const db = getDb();
  const yearStr = String(year);

  const rows = db
    .select({
      productName: contractItems.productNameSnapshot,
      itemsCount: count(),
      totalSelling: sql<number>`COALESCE(SUM(${contractItems.sellingPrice}), 0)`,
      totalCost: sql<number | null>`SUM(${contractItems.productCostPriceSnapshot})`,
    })
    .from(contractItems)
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .groupBy(contractItems.productNameSnapshot)
    .all();

  const items = rows
    .map((r) => ({
      rank: 0,
      productName: r.productName,
      itemsCount: r.itemsCount,
      totalSelling: r.totalSelling ?? 0,
      totalCost: includeCost ? r.totalCost ?? null : null,
      totalProfit: includeCost
        ? (r.totalSelling ?? 0) - (r.totalCost ?? 0)
        : null,
    }))
    .sort((a, b) => b.totalSelling - a.totalSelling)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  return { year, items };
}

// ============================================================
// getTopCustomers — الزبائن الأكثر شراءً
// ============================================================
// contract_items لا يحمل customerId — الربط عبر contracts.
// اسم الزبون يُقرأ من جدول customers (إن حُذف نعرض #id بدل فشل التقرير).

export async function getTopCustomers(
  year: number,
  limit: number,
  session: Session
) {
  const db = getDb();
  const yearStr = String(year);

  const rows = db
    .select({
      customerId: contracts.customerId,
      itemsCount: count(),
      totalSelling: sql<number>`COALESCE(SUM(${contractItems.sellingPrice}), 0)`,
    })
    .from(contractItems)
    .innerJoin(
      contracts,
      and(
        eq(contractItems.contractId, contracts.id),
        eq(contracts.storeId, session.storeId)
      )
    )
    .where(
      and(
        eq(contractItems.storeId, session.storeId),
        isNull(contractItems.deletedAt),
        sql`strftime('%Y', ${contractItems.createdAt}) = ${yearStr}`
      )
    )
    .groupBy(contracts.customerId)
    .all();

  const ids = rows.map((r) => r.customerId);
  const customerRows =
    ids.length > 0
      ? db
          .select({
            id: customers.id,
            firstName: customers.firstName,
            lastName: customers.lastName,
            ccp: customers.ccp,
          })
          .from(customers)
          .where(inArray(customers.id, ids))
          .all()
      : [];
  const byId = new Map(customerRows.map((c) => [c.id, c]));

  const items = rows
    .map((r) => {
      const c = byId.get(r.customerId);
      return {
        rank: 0,
        customerId: r.customerId,
        name: c ? `${c.lastName} ${c.firstName}` : `#${r.customerId}`,
        ccp: c?.ccp ?? "",
        itemsCount: r.itemsCount,
        totalSelling: r.totalSelling ?? 0,
      };
    })
    .sort((a, b) => b.totalSelling - a.totalSelling)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  return { year, items };
}

// ============================================================
// getDelinquentCustomers — الزبائن المتوقفون عن الدفع
// ============================================================
// تعريف «المتوقف عن الدفع»: زبون لديه أقساط فات استحقاقها ولم تُحصّل
// بعد (pending / rejected / opposition / account_closed / stopped) — أي أن التحصيل
// توقف فعليًا عند تاريخ الاستحقاق.
// لكل زبون يُجمَّع فوق كل أقساطه غير المحصّلة:
//   - المتأخر (overdue): الفائت غير المحصّل — سبب إدراجه في القائمة
//   - المتبقي (remaining): كل غير المحصّل على عقوده (متأخر + قادم لم يُقتطع)
//   - الدفعات (paid): ما حُصّل منه فعليًا (deducted + manual_paid) على عقوده كلها
//   - العقود: مراجع العقود التي تحمل المتبقي (FP + YY + NNNN)
// البحث والفلترة على مستوى الزبون:
//   - search: فلسفة بحث الزبائن نفسها — كلمات متعددة AND بينها، وداخل
//     الكلمة تطابق الاسم (lower) OR حساب CCP (مع اقتطاع الأصفار البادئة
//     من الكلمة الرقمية فتطابق 584 و0005848194 معًا)
//   - severity: يجب أن يملك الزبون قسطًا متأخرًا بهذه الحالة
//   - months: يجب أن يملك قسطًا متأخرًا ضمن آخر N أشهر (0 = كل الفترات)
// الإجماليات (totals) تُحسب فوق كل الزبائن المطابقين — لا صفحة العرض فقط.

const delinquentCustomersSchema = z.object({
  search: z.string().trim().max(120).optional(),
  severity: z
    .enum(["all", "missed", "rejected", "opposition", "account_closed"])
    .default("all"),
  months: z.number().int().min(0).max(24).default(0), // 0 = كل الفترات
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

// الحالات غير المحصّلة التي تدخل في تعريف «المتوقف» والمتبقي.
// split مستبعدة دائمًا (أصل القسط المقسّم لا يُحسب مرتين — أجزاؤها تحمل
// حالتها بنفسها).
// stopped (متوقفة) مُدرجة: توقيف الاقتطاع لا يلغي المتبقي — يبقى ظاهرًا
// في المتأخرات والمتوقفين عن الدفع لحسابه يدويًا.
const DELINQUENT_UNPAID_STATUSES: Array<
  "pending" | "rejected" | "opposition" | "account_closed" | "stopped"
> = ["pending", "rejected", "opposition", "account_closed", "stopped"];

// مرجع العقد من (سنة، تسلسل) — بلا لاحقة البند: FP + YY + NNNN
// نفس صيغة contracts.service.ts عند توليد مراجع البنود.
function contractRef(year: number, sequence: number): string {
  return `FP${String(year).slice(-2)}${String(sequence).padStart(4, "0")}`;
}

// بحث بالاسم أو CCP على مستوى الزبون — منطق مطابق لـ buildSearchCondition
// في debits.service.ts لكنه هنا في JS لأن التجميع يجري في الذاكرة.
function customerMatchesSearch(
  name: string,
  ccp: string,
  rawSearch: string | undefined
): boolean {
  const normalized = (rawSearch ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!normalized) return true;
  const nameL = name.toLowerCase();
  return normalized.split(" ").every((token) => {
    const t = token.toLowerCase();
    // للأرقام نقتطع الأصفار البادئة قبل المطابقة (نفس سلوك بحث الاقتطاعات)
    const ccpToken = /^\d+$/.test(token) ? token.replace(/^0+/, "") || "0" : t;
    return nameL.includes(t) || ccp.includes(ccpToken);
  });
}

export async function getDelinquentCustomers(
  input: {
    search?: string;
    severity: "all" | "missed" | "rejected" | "opposition" | "account_closed";
    months: number;
    page: number;
    pageSize: number;
  },
  session: Session
) {
  const db = getDb();
  const todayIso = toIso(new Date());
  const cutoffIso =
    input.months > 0 ? toIso(subMonths(new Date(), input.months)) : null;

  // 1) كل الأقساط غير المحصّلة للمحل — سطر واحد لكل قسط. بلا فلترة
  //    بالتاريخ هنا: التصنيف (متأخر/قادم) وفلترة الفترة تُطبَّق في JS
  //    فوق نفس الجلب الواحد.
  const unpaidRows = db
    .select({
      customerId: installments.customerId,
      name: installments.customerNameSnapshot,
      ccp: installments.customerCcpSnapshot,
      ccpKey: installments.customerCcpKeySnapshot,
      status: installments.status,
      amount: installments.amount,
      dueDate: installments.dueDate,
      contractId: installments.contractId,
    })
    .from(installments)
    .where(
      and(
        eq(installments.storeId, session.storeId),
        isNull(installments.deletedAt),
        ne(installments.status, "split"),
        inArray(installments.status, DELINQUENT_UNPAID_STATUSES)
      )
    )
    .all();

  interface DelinquentAgg {
    customerId: number;
    name: string;
    ccp: string;
    ccpKey: string;
    unpaidOverdueCount: number;
    unpaidOverdueAmount: number;
    missedCount: number;
    rejectedCount: number;
    oppositionCount: number;
    accountClosedCount: number;
    remainingCount: number;
    remainingAmount: number;
    oldestOverdueDueDate: string | null;
    lastDueDate: string | null;
    hasOverdueInPeriod: boolean;
    contractIds: Set<number>;
  }

  const grouped = new Map<number, DelinquentAgg>();
  for (const r of unpaidRows) {
    let g = grouped.get(r.customerId);
    if (!g) {
      g = {
        customerId: r.customerId,
        name: r.name,
        ccp: r.ccp,
        ccpKey: r.ccpKey,
        unpaidOverdueCount: 0,
        unpaidOverdueAmount: 0,
        missedCount: 0,
        rejectedCount: 0,
        oppositionCount: 0,
        accountClosedCount: 0,
        remainingCount: 0,
        remainingAmount: 0,
        oldestOverdueDueDate: null,
        lastDueDate: null,
        hasOverdueInPeriod: false,
        contractIds: new Set<number>(),
      };
      grouped.set(r.customerId, g);
    }

    const overdue = r.dueDate < todayIso;
    if (overdue) {
      g.unpaidOverdueCount++;
      g.unpaidOverdueAmount += r.amount;
      if (r.status === "pending") g.missedCount++;
      else if (r.status === "rejected") g.rejectedCount++;
      else if (r.status === "opposition") g.oppositionCount++;
      else if (r.status === "account_closed") g.accountClosedCount++;
      if (!g.oldestOverdueDueDate || r.dueDate < g.oldestOverdueDueDate) {
        g.oldestOverdueDueDate = r.dueDate;
      }
      // فلترة الفترة: وجود قسط متأخر ضمن آخر N أشهر
      if (!cutoffIso || r.dueDate >= cutoffIso) {
        g.hasOverdueInPeriod = true;
      }
    }

    // المتبقي الكلي: كل غير المحصّل (متأخر + قادم لم يُقتطع بعد)
    g.remainingCount++;
    g.remainingAmount += r.amount;
    if (!g.lastDueDate || r.dueDate > g.lastDueDate) g.lastDueDate = r.dueDate;
    g.contractIds.add(r.contractId);
  }

  // 2) الفلترة على مستوى الزبون — التضمين يتطلب قسطًا متأخرًا (ضمن
  //    الفترة إن حُدّدت) ثم الحالة ثم البحث.
  let customers = Array.from(grouped.values()).filter((c) => c.hasOverdueInPeriod);
  if (input.severity !== "all") {
    const field: Record<
      "missed" | "rejected" | "opposition" | "account_closed",
      "missedCount" | "rejectedCount" | "oppositionCount" | "accountClosedCount"
    > = {
      missed: "missedCount",
      rejected: "rejectedCount",
      opposition: "oppositionCount",
      account_closed: "accountClosedCount",
    };
    const key = field[input.severity];
    customers = customers.filter((c) => c[key] > 0);
  }
  if (input.search) {
    customers = customers.filter((c) =>
      customerMatchesSearch(c.name, c.ccp, input.search)
    );
  }

  // الأكثر دينًا أولًا (المتبقي الكلي)
  customers.sort((a, b) => b.remainingAmount - a.remainingAmount);

  // 3) الدفعات المحصّلة (deducted + manual_paid) لكل زبائن القائمة —
  //    استعلام واحد يخدم صفحات العرض والإجماليات معًا.
  const ids = customers.map((c) => c.customerId);
  const paidRows =
    ids.length > 0
      ? db
          .select({
            customerId: installments.customerId,
            cnt: count(),
            amt: sql<number>`COALESCE(SUM(${installments.amount}), 0)`.mapWith(
              Number
            ),
          })
          .from(installments)
          .where(
            and(
              eq(installments.storeId, session.storeId),
              isNull(installments.deletedAt),
              // نفس COLLECTED_STATUSES أعلاه — كتابة مباشرة لتوافق أنواع
              // inArray مع عمود الحالة (نمط باقي الاستدعاءات في هذا الملف)
              inArray(installments.status, ["deducted", "manual_paid"]),
              inArray(installments.customerId, ids)
            )
          )
          .groupBy(installments.customerId)
          .all()
      : [];
  const paidByCustomer = new Map(
    paidRows.map((p) => [p.customerId, { cnt: p.cnt, amt: p.amt ?? 0 }])
  );

  const totals = {
    customers: customers.length,
    remainingAmount: customers.reduce((s, c) => s + c.remainingAmount, 0),
    overdueAmount: customers.reduce((s, c) => s + c.unpaidOverdueAmount, 0),
    overdueCount: customers.reduce((s, c) => s + c.unpaidOverdueCount, 0),
    paidAmount: customers.reduce(
      (s, c) => s + (paidByCustomer.get(c.customerId)?.amt ?? 0),
      0
    ),
    paidCount: customers.reduce(
      (s, c) => s + (paidByCustomer.get(c.customerId)?.cnt ?? 0),
      0
    ),
  };

  // 4) تقسيم الصفحات في الذاكرة + مراجع عقود صفحة العرض فقط
  const total = customers.length;
  const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
  const safePage = Math.min(input.page, totalPages);
  const pageCustomers = customers.slice(
    (safePage - 1) * input.pageSize,
    safePage * input.pageSize
  );

  const contractIds = [
    ...new Set(pageCustomers.flatMap((c) => [...c.contractIds])),
  ];
  const contractRows =
    contractIds.length > 0
      ? db
          .select({
            id: contracts.id,
            year: contracts.year,
            sequence: contracts.sequence,
          })
          .from(contracts)
          .where(
            and(
              eq(contracts.storeId, session.storeId),
              isNull(contracts.deletedAt),
              inArray(contracts.id, contractIds)
            )
          )
          .all()
      : [];
  const refById = new Map(
    contractRows.map((c) => [c.id, contractRef(c.year, c.sequence)])
  );

  const items = pageCustomers.map((c) => {
    const paid = paidByCustomer.get(c.customerId);
    const contractRefs = [...c.contractIds]
      .map((id) => refById.get(id))
      .filter((r): r is string => Boolean(r))
      .sort();
    return {
      customerId: c.customerId,
      customerName: c.name,
      ccp: c.ccp,
      ccpKey: c.ccpKey,
      contractsCount: contractRefs.length,
      contractRefs,
      overdueCount: c.unpaidOverdueCount,
      overdueAmount: c.unpaidOverdueAmount,
      missedCount: c.missedCount,
      rejectedCount: c.rejectedCount,
      oppositionCount: c.oppositionCount,
      accountClosedCount: c.accountClosedCount,
      remainingCount: c.remainingCount,
      remainingAmount: c.remainingAmount,
      paidCount: paid?.cnt ?? 0,
      paidAmount: paid?.amt ?? 0,
      worstSeverity:
        c.accountClosedCount > 0
          ? ("account_closed" as const)
          : c.oppositionCount > 0
            ? ("opposition" as const)
            : c.rejectedCount > 0
              ? ("rejected" as const)
              : ("missed" as const),
      oldestDueDate: c.oldestOverdueDueDate,
      lastDueDate: c.lastDueDate,
    };
  });

  return {
    items,
    total,
    page: safePage,
    pageSize: input.pageSize,
    totalPages,
    totals,
  };
}

// ============================================================
// Controllers — تركيب سلسلة الـ middleware (نفس نمط باقي الموديولات)
// ============================================================

export const getProfitReportController = requireAuth(
  requirePermission("reports.profitView", async (input: any, session: any) =>
    withValidation(profitReportSchema, (validInput) =>
      getProfitReport(validInput.year, session)
    )(input)
  )
);

export const getMonthlySummaryController = requireAuth(async (input: any, session: any) =>
  withValidation(monthlySummarySchema, (validInput) =>
    getMonthlySummary(validInput.month, validInput.year, session)
  )(input)
);

export const getYearTrendController = requireAuth(async (input: any, session: any) =>
  withValidation(yearTrendSchema, (validInput) =>
    getYearTrend(validInput.year, session)
  )(input)
);

// المتأخرات — بلا مدخلات
export const getOutstandingController = requireAuth(
  async (_input: unknown, session: Session) => getOutstandingReport(session)
);

export const getRiskCustomersController = requireAuth(async (input: any, session: any) =>
  withValidation(riskCustomersSchema, (validInput) =>
    getRiskCustomers(validInput.months, validInput.limit, session)
  )(input)
);

export const getTopProductsController = requireAuth(async (input: any, session: any) =>
  withValidation(topSchema, (validInput) =>
    getTopProducts(validInput.year, validInput.limit, session, hasCostView(session))
  )(input)
);

export const getTopCustomersController = requireAuth(async (input: any, session: any) =>
  withValidation(topSchema, (validInput) =>
    getTopCustomers(validInput.year, validInput.limit, session)
  )(input)
);

// الزبائن المتوقفون عن الدفع — بحث + فلترة بالحالة والفترة، متاح لكل الأدوار
export const getDelinquentCustomersController = requireAuth(
  async (input: any, session: any) =>
    withValidation(delinquentCustomersSchema, (validInput) =>
      getDelinquentCustomers(validInput, session)
    )(input)
);
