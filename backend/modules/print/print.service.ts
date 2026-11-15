// backend/modules/print/print.service.ts
// جلب بيانات نموذج DEMANDE DE PRELEVEMENT SUR COMPTE CCP لطباعته.
//
// القناة: print:getPrelevementData
// المدخل: contractItemId (البند الذي نطبع نموذج اقتطاعه)
// المخرج: بيانات النموذج (الزبون + المحل + خطة الأقساط + المرجع).
//
// النموذج المطبوع رسمي (فرنسي) ولا يتبع لغة الواجهة — يبقى LTR دائمًا.
// التواريخ تُعرض بصيغة dd-mm-yyyy (متّفق عليها مع Algérie Poste في النموذج الأصلي).

import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "../../lib/db";
import {
  contractItems,
  contracts,
  customers,
  stores,
} from "../../../db/schema";
import { NotFoundError } from "../../middleware/errors";
import { fromIso, toDisplayDash } from "../../lib/dateUtils";
import type { Session } from "../../lib/auth";
import type { GetPrelevementDataInput } from "./print.schema";

// ============================================================
// النتيجة المُعادة للـ renderer (تطابق PrelevementFormData في الـ frontend)
// ============================================================
export interface PrelevementData {
  // الزبون
  nom: string;
  prenom: string;
  ccpA: string;
  cleA: string;
  // المحل
  ccpB: string;
  cleB: string;
  // خطة الأقساط
  jourPrel: 10 | 30;
  ddebut: string;       // dd-mm-yyyy (display)
  montant: number;
  nbrEcheance: number;
  // المرجع
  reference: string;
  // التوقيع
  faitLieu: string;     // اسم المحل افتراضيًا
  faitDate: string;     // dd-mm-yyyy (اليوم)
  // معرّفات للمرجعية (لا تُعرض في النموذج لكنها تُسهّل التتبّع)
  contractItemId: number;
  contractId: number;
  customerId: number;
  storeId: number;
}

// ============================================================
// getPrelevementData — يجمع كل بيانات النموذج من DB
// ============================================================
export async function getPrelevementData(
  input: GetPrelevementDataInput,
  session: Session
): Promise<PrelevementData> {
  const db = getDb();

  // 1. البند (contract_item) — يجب أن ينتمي لمحل الجلسة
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
    throw new NotFoundError("البند غير موجود أو لا ينتمي لمحلك.");
  }

  // 2. العقد الأب (للسنة + sequence)
  const contract = db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.id, item.contractId),
        eq(contracts.storeId, session.storeId),
        isNull(contracts.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!contract) {
    throw new NotFoundError("العقد الأب غير موجود.");
  }

  // 3. الزبون
  const customer = db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, contract.customerId),
        eq(customers.storeId, session.storeId),
        isNull(customers.deletedAt)
      )
    )
    .limit(1)
    .all()[0];

  if (!customer) {
    throw new NotFoundError("الزبون غير موجود.");
  }

  // 4. المحل (لـ ccpB + cleB + اسم المحل للتوقيع)
  const store = db
    .select()
    .from(stores)
    .where(eq(stores.id, session.storeId))
    .limit(1)
    .all()[0];

  if (!store) {
    throw new NotFoundError("المحل غير موجود.");
  }

  // 5. تحويل التاريخ ddebut من ISO إلى dd-mm-yyyy
  //    (item.ddebut مُخزّن بصيغة ISO yyyy-mm-dd — انظر contracts.service.ts)
  const ddebutDate = fromIso(item.ddebut);
  const ddebutDisplay = ddebutDate
    ? toDisplayDash(ddebutDate)
    : item.ddebut;

  // 6. تاريخ اليوم (للتوقيع) بصيغة dd-mm-yyyy
  const faitDate = toDisplayDash(new Date());

  // 7. تطبيع الأسماء: النموذج الرسمي يستعمل UPPERCASE
  const nom = (customer.lastName || "").toUpperCase();
  const prenom = (customer.firstName || "").toUpperCase();

  return {
    nom,
    prenom,
    ccpA: customer.ccp,
    cleA: customer.ccpKey,
    ccpB: store.ccp,
    cleB: store.ccpKey,
    jourPrel: item.jourPrel as 10 | 30,
    ddebut: ddebutDisplay,
    montant: item.amount,
    nbrEcheance: item.nbrEcheance,
    reference: item.reference,
    faitLieu: store.name,
    faitDate,
    contractItemId: item.id,
    contractId: contract.id,
    customerId: customer.id,
    storeId: store.id,
  };
}
