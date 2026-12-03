"use strict";
// backend/modules/print/print.service.ts
// جلب بيانات نموذج DEMANDE DE PRELEVEMENT SUR COMPTE CCP لطباعته.
//
// القناة: print:getPrelevementData
// المدخل: contractItemId (البند الذي نطبع نموذج اقتطاعه)
// المخرج: بيانات النموذج (الزبون + المحل + خطة الأقساط + المرجع).
//
// النموذج المطبوع رسمي (فرنسي) ولا يتبع لغة الواجهة — يبقى LTR دائمًا.
// التواريخ تُعرض بصيغة dd-mm-yyyy (متّفق عليها مع Algérie Poste في النموذج الأصلي).
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrelevementData = getPrelevementData;
const drizzle_orm_1 = require("drizzle-orm");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const errors_1 = require("../../middleware/errors");
const dateUtils_1 = require("../../lib/dateUtils");
// ============================================================
// getPrelevementData — يجمع كل بيانات النموذج من DB
// ============================================================
async function getPrelevementData(input, session) {
    const db = (0, db_1.getDb)();
    // 1. البند (contract_item) — يجب أن ينتمي لمحل الجلسة
    const item = db
        .select()
        .from(schema_1.contractItems)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contractItems.id, input.contractItemId), (0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt)))
        .limit(1)
        .all()[0];
    if (!item) {
        throw new errors_1.NotFoundError("البند غير موجود أو لا ينتمي لمحلك.");
    }
    // 2. العقد الأب (للسنة + sequence)
    const contract = db
        .select()
        .from(schema_1.contracts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.contracts.id, item.contractId), (0, drizzle_orm_1.eq)(schema_1.contracts.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contracts.deletedAt)))
        .limit(1)
        .all()[0];
    if (!contract) {
        throw new errors_1.NotFoundError("العقد الأب غير موجود.");
    }
    // 3. الزبون
    const customer = db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customers.id, contract.customerId), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .limit(1)
        .all()[0];
    if (!customer) {
        throw new errors_1.NotFoundError("الزبون غير موجود.");
    }
    // 4. المحل (لـ ccpB + cleB + اسم المحل للتوقيع)
    const store = db
        .select()
        .from(schema_1.stores)
        .where((0, drizzle_orm_1.eq)(schema_1.stores.id, session.storeId))
        .limit(1)
        .all()[0];
    if (!store) {
        throw new errors_1.NotFoundError("المحل غير موجود.");
    }
    // 5. تحويل التاريخ ddebut من ISO إلى dd-mm-yyyy
    //    (item.ddebut مُخزّن بصيغة ISO yyyy-mm-dd — انظر contracts.service.ts)
    const ddebutDate = (0, dateUtils_1.fromIso)(item.ddebut);
    const ddebutDisplay = ddebutDate
        ? (0, dateUtils_1.toDisplayDash)(ddebutDate)
        : item.ddebut;
    // 6. تاريخ اليوم (للتوقيع) بصيغة dd-mm-yyyy
    const faitDate = (0, dateUtils_1.toDisplayDash)(new Date());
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
        jourPrel: item.jourPrel,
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
