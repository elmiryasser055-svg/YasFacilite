import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { appSettings, stores } from "../../../db/schema";

// مفاتيح بيانات المتجر — تُكتب في appSettings **وتُزامَن** مع جدول stores.
// لماذا المزامنة إلزامية؟ هناك قارئان لبيانات المتجر:
//  1) الجلسة عند الدخول (auth.service/login): storeName: store.name — من
//     جدول stores (وهذا ما يعرضه Dashboard في العنوان).
//  2) طباعة وصل الاقتطاع (print.service): faitLieu: store.name و ccpB/cleB
//     الاحتياطية من store.ccp/store.ccpKey — من جدول stores أيضًا.
// لو كتبنا مفتاح settings فقط ليبقى القارئان على القيم القديمة (العلة
// المُبلغ عنها: تحديث اسم المتجر لا يظهر في Dashboard).
const STORE_KEY_TO_COLUMN: Record<
  string,
  "name" | "phone" | "address" | "ccp" | "ccpKey"
> = {
  "store.name": "name",
  "store.phone": "phone",
  "store.address": "address",
  "store.ccp": "ccp",
  "store.ccpKey": "ccpKey",
};

export async function getSetting(key: string): Promise<string> {
  const db = getDb();
  const setting = db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .limit(1)
    .all()[0];
  return setting?.value ?? "";
}

// getAllSettings — يعيد كل الإعدادات؛ مفاتيح store.* الناقصة تُملأ من
// جدول stores حتى لا تظهر حقول بيانات المتجر فارغة في أول فتح للإعدادات
// (القيم الحقيقية وُضعت في التسجيل الأولي داخل stores لا في appSettings).
// session اختياري حتى لا يكسر استدعاءات system.ipc القديمة إن أُضيفت.
export async function getAllSettings(
  session?: { storeId: number }
): Promise<Record<string, string>> {
  const db = getDb();
  const rows = db.select().from(appSettings).all();
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }

  const hasStoreKey = Object.keys(STORE_KEY_TO_COLUMN).some(
    (k) => k in result
  );
  if (!hasStoreKey && session) {
    const store = db
      .select()
      .from(stores)
      .where(eq(stores.id, session.storeId))
      .limit(1)
      .all()[0];
    if (store) {
      for (const [key, column] of Object.entries(STORE_KEY_TO_COLUMN)) {
        result[key] = (store[column] as string | null) ?? "";
      }
    }
  }
  return result;
}

export async function setSetting(
  key: string,
  value: string,
  session?: { storeId: number }
): Promise<{ key: string; value: string }> {
  const db = getDb();
  const trimmed = value.trim();

  db.insert(appSettings)
    .values({ key, value: trimmed })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: trimmed, updatedAt: new Date().toISOString() },
    })
    .run();

  // مزامنة عمود المتجر المقابل في جدول stores — مصدر الجلسة والطباعة.
  // القيمة الفارغة لا تُكتب في الأعمدة (NOT NULL) — تُمسك في الإعدادات فقط.
  const column = STORE_KEY_TO_COLUMN[key];
  if (column && trimmed && session) {
    const store = db
      .select()
      .from(stores)
      .where(eq(stores.id, session.storeId))
      .limit(1)
      .all()[0];
    if (store) {
      const now = new Date().toISOString();
      // switch صريح بدل مفتاح محسوب — أمان الأنواع مع دريزل
      switch (column) {
        case "name":
          db.update(stores)
            .set({ name: trimmed, updatedAt: now })
            .where(eq(stores.id, store.id))
            .run();
          break;
        case "phone":
          db.update(stores)
            .set({ phone: trimmed, updatedAt: now })
            .where(eq(stores.id, store.id))
            .run();
          break;
        case "address":
          db.update(stores)
            .set({ address: trimmed, updatedAt: now })
            .where(eq(stores.id, store.id))
            .run();
          break;
        case "ccp":
          db.update(stores)
            .set({ ccp: trimmed, updatedAt: now })
            .where(eq(stores.id, store.id))
            .run();
          break;
        case "ccpKey":
          db.update(stores)
            .set({ ccpKey: trimmed, updatedAt: now })
            .where(eq(stores.id, store.id))
            .run();
          break;
      }
    }
  }

  return { key, value: trimmed };
}