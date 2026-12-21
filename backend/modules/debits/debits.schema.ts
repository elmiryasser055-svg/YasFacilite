import { z } from "zod";

// --- شاشة اقتطاعات الشهر ---
export const getMonthlyDebitsSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
  // فلتر الفئة — اختياري: الفئات تُسجل في قاعدة البيانات وتُجلب في
  // الواجهة عبر categories:list. بدون الفلتر = كل الفئات معًا
  // (لا فلترة باليوم 10/30).
  categoryId: z.number().int().positive().optional(),
  // فلتر حالة الاقتطاع — اختياري: بدون الفلتر = كل الحالات.
  // "split" غير مقبول عمدًا — الأصل المقسّم يُستبعد دائمًا من القائمة
  // في الخدمة (ne status split)، والأجزاء تظهر بحالاتها الفعلية.
  status: z
    .enum([
      "pending",
      "deducted",
      "rejected",
      "opposition",
      "account_closed",
      "manual_paid",
      "stopped",
    ])
    .optional(),
  // بحث نصي اختياري بالاسم أو حساب CCP — يُطبَّق على snapshots القسط
  // (customerNameSnapshot / customerCcpSnapshot) فوق كل الفلاتر الأخرى.
  // نص فارغ أو مسافات فقط = بلا بحث (القائمة كاملة). الإحصائيات المُعادة
  // (stats) محسوبة بعد تطبيق البحث أيضًا فتبقى البطاقات متسقة مع القائمة.
  search: z.string().trim().max(120).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
});

// --- تصدير ETAT BALAYAGE للزبائن الجدد (نفس أعمدة الملف السابق) ---
// الشهر/السنة = شهر بدء العقود المطلوب (ddebut داخل الشهر) — وليس شهر
// تسجيل الزبون ولا شهر استحقاق باقي الأقساط. الفئة اختيارية: تقصّ القائمة
// على البنود في تلك الفئة.
export const exportNewCustomersSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2099),
  categoryId: z.number().int().positive().optional(),
});

// --- استيراد RETOUR ---
export const importRetourSchema = z.object({
  filePath: z.string().min(1, "مسار ملف RETOUR مطلوب."),
});

// --- تحديث حالة قسط ---
// ملاحظة: الحالة "split" (أصل مقسّم) لا تُضبط يدويًا — تُدار حصريًا
// عبر debits:splitInstallment / debits:unsplitInstallment.
// "stopped" (متوقفة) — تُضبط يدويًا أو تلقائيًا عند طباعة رسالة
// «توقيف عملية الإقتطاع» من صفحة الطباعة: كل أقساط العقد المختار
// المعلّقة (pending) تصبح stopped فتختفي من دورة الاقتطاع الشهرية.
export const updateInstallmentStatusSchema = z.object({
  installmentId: z.number().int().positive(),
  status: z.enum([
    "pending",
    "deducted",
    "rejected",
    "opposition",
    "account_closed",
    "manual_paid",
    "stopped",
  ]),
});

// --- تقسيم قسط (split) ---
// القسط 8000 مع parts=4 → 4 أقساط × 2000 في نفس الشهر ونفس jourPrel،
// كل جزء بسطر مستقل في ETAT BALAYAGE ومرجع ملوّن "-1"، "-2"...
// الحد الأقصى 10 أجزاء — عمليًا لا معنى لتقسيم أكبر لملف بنكي شهري.
export const splitInstallmentSchema = z.object({
  installmentId: z.number().int().positive(),
  parts: z.number().int().min(2, "التقسيم لا يقل عن جزأين.").max(10, "التقسيم لا يزيد عن 10 أجزاء."),
});

// --- إلغاء تقسيم (unsplit) ---
// installmentId = معرّف الأصل (status="split") أو أيٍّ من أجزائه.
// متاح فقط قبل اقتطاع أي جزء (كل الأجزاء ما تزال pending).
export const unsplitInstallmentSchema = z.object({
  installmentId: z.number().int().positive(),
});

export type GetMonthlyDebitsInput = z.infer<typeof getMonthlyDebitsSchema>;
export type ExportNewCustomersInput = z.infer<typeof exportNewCustomersSchema>;
export type ImportRetourInput = z.infer<typeof importRetourSchema>;
export type SplitInstallmentInput = z.infer<typeof splitInstallmentSchema>;
export type UnsplitInstallmentInput = z.infer<typeof unsplitInstallmentSchema>;
