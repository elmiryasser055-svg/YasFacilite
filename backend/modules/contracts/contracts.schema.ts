
import { z } from "zod";

// --- Create Contract Item (البند الكامل مع توليد الأقساط) ---
// هذا يُنشئ العقد الأب إذا لم يوجد + البند + كل الأقساط في transaction واحدة.
export const createContractItemSchema = z
  .object({
    customerId: z.number().int().positive("الزبون مطلوب."),
    // المنتج — اختياري الآن: إما productId (اختيار من الكتالوج) أو
    // productName (اسم مكتوب حرًا دون مرور بالكتالوج). productId nullable
    // في المخطط عمدًا: البند يحفظ snapshot الاسم وسعر التكلفة وقت البيع.
    productId: z.number().int().positive().optional(),
    productName: z
      .string()
      .trim()
      .min(1, "المنتج مطلوب — اختر من القائمة أو اكتب اسم المنتج.")
      .max(200, "اسم المنتج طويل جدًا (الحد 200 حرف).")
      .optional(),
    // فئة الاقتطاع — تحدد حساب CCP المُوجَّه إليه الوصل.
    // null أو حذفها = بند على حساب المحل (السلوك القديم).
    categoryId: z.number().int().positive().nullable().optional(),
    // خطة الأقساط
    sellingPrice: z.number().positive("سعر البيع مطلوب."),
    amount: z.number().positive("مبلغ القسط مطلوب."),
    nbrEcheance: z.number().int().min(1, "عدد الأقساط مطلوب.").max(120),
    // يوم الاقتطاع — لم يعد 10/30. تواريخ الأقساط تتبع ddebut (نفس يوم
    // كل شهر) واليوم يُشتق منها في الخدمة. اختياري: إن أُرسل من واجهة
    // قديمة حُفظ كما هو (1-31).
    jourPrel: z.number().int().min(1).max(31).optional(),
    ddebut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "DDebut بصيغة ISO (yyyy-mm-dd)."),
    notes: z.string().max(500).optional(),
  })
  .refine(
    // المنتج مطلوب بأحد الشكلين: اختيار من الكتالوج (productId)
    // أو اسم مكتوب (productName) — لا يقبل الاثنين معًا فارغين.
    (v) =>
      v.productId != null ||
      (v.productName != null && v.productName.trim().length > 0),
    {
      message: "المنتج مطلوب — اختر من القائمة أو اكتب اسم المنتج.",
      path: ["productName"],
    }
  );

export const contractItemIdSchema = z.object({
  id: z.number().int().positive(),
});

export const contractIdSchema = z.object({
  id: z.number().int().positive(),
});

export const getByCustomerSchema = z.object({
  customerId: z.number().int().positive(),
});

export type CreateContractItemInput = z.infer<typeof createContractItemSchema>;