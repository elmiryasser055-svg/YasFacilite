"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMonthlyDebits = getMonthlyDebits;
exports.exportBalayageFile = exportBalayageFile;
exports.importRetourFile = importRetourFile;
exports.updateInstallmentStatus = updateInstallmentStatus;
exports.splitInstallment = splitInstallment;
exports.unsplitInstallment = unsplitInstallment;
const drizzle_orm_1 = require("drizzle-orm");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const db_1 = require("../../lib/db");
const schema_1 = require("../../../db/schema");
const excelExport_1 = require("../../lib/excelExport");
const sync_1 = require("../../lib/sync");
const errors_1 = require("../../middleware/errors");
const logger_1 = require("../../lib/logger");
// ============================================================
// getMonthly — شاشة اقتطاعات الشهر
// ============================================================
// [تقسيم الاقتطاع] نستبعد الأصول المقسّمة (status="split") —
// أجزاؤها تظهر مكانها كسطور مستقلة. الأصل نفسه يبقى في قاعدة
// البيانات كسجل مرجعي (مبلغه الأصلي 8000) ويُستعاد عند إلغاء التقسيم.
async function getMonthlyDebits(input, session) {
    const db = (0, db_1.getDb)();
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.jourPrel, input.jourPrel), (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, input.month), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, input.year), (0, drizzle_orm_1.ne)(schema_1.installments.status, "split"));
    const [rows, totalResult] = await Promise.all([
        db
            .select()
            .from(schema_1.installments)
            .where(whereClause)
            .limit(input.pageSize)
            .offset((input.page - 1) * input.pageSize)
            // ترتيب ثانوي بالمرجع: أجزاء التقسيم (-1، -2...) تظهر متجاورة
            .orderBy(schema_1.installments.customerNameSnapshot, schema_1.installments.reference)
            .all(),
        db.select({ value: (0, drizzle_orm_1.count)() }).from(schema_1.installments).where(whereClause).all(),
    ]);
    const total = totalResult[0]?.value ?? 0;
    return {
        items: rows,
        total,
        page: input.page,
        pageSize: input.pageSize,
        totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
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
async function exportBalayageFile(input, session) {
    const db = (0, db_1.getDb)();
    // قراءة المحل (لـ CompteB + CLE في كل صف — ثابت لكل صفوف المحل)
    const store = db
        .select()
        .from(schema_1.stores)
        .where((0, drizzle_orm_1.eq)(schema_1.stores.id, session.storeId))
        .limit(1)
        .all()[0];
    if (!store) {
        throw new errors_1.NotFoundError("المحل غير موجود.");
    }
    // 🔧 إصلاح حرج #1: مصدر البيانات = installments المفلترة بـ dueMonth/dueYear.
    //
    // قبل الإصلاح: كان الفلتر على contract_items بـ strftime('%m'/'%Y', ddebut)،
    // أي "كل البنود التي بدأت في هذا الشهر". هذا يجعل BALAYAGE للشهر N يحوي
    // فقط العقود الجديدة في الشهر N، ويفقد كل الأقساط المستحقة لعقود سابقة
    // (الشهر الثاني والثالث... لكل عقد). الدورة الشهرية تنكسر بعد الشهر الأول.
    //
    // بعد الإصلاح: الفلتر على installments بـ dueMonth + dueYear + jourPrel +
    // status = "pending" — أي "كل الأقساط المستحقة هذا الشهر ولم تُعالج بعد".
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
        installment: schema_1.installments,
        item: schema_1.contractItems,
        customer: schema_1.customers,
    })
        .from(schema_1.installments)
        .innerJoin(schema_1.contractItems, (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.contractItemId, schema_1.contractItems.id), (0, drizzle_orm_1.eq)(schema_1.contractItems.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.contractItems.deletedAt)))
        .innerJoin(schema_1.customers, (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.customerId, schema_1.customers.id), (0, drizzle_orm_1.eq)(schema_1.customers.storeId, session.storeId), (0, drizzle_orm_1.isNull)(schema_1.customers.deletedAt)))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.jourPrel, input.jourPrel), (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, input.month), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, input.year), (0, drizzle_orm_1.eq)(schema_1.installments.status, "pending")))
        // أجزاء التقسيم تظهر متجاورة وبترتيبها الملوّن في ملف BALAYAGE
        .orderBy(schema_1.installments.customerNameSnapshot, schema_1.installments.reference)
        .all();
    if (matched.length === 0) {
        throw new errors_1.BusinessRuleError("لا توجد أقساط مستحقة مطابقة لهذا الشهر والفئة.");
    }
    // بناء صفوف التصدير — كل قسط مستحق = صف واحد في ETAT BALAYAGE.
    // [تقسيم الاقتطاع] القسط المقسّم ينتج عدة صفوف (جزء = سطر) بمبلغ
    // الجزء ومرجعه الملوّن، والمجموع يبقى مطابقًا للخطة الأصلية.
    const rows = matched.map(({ installment, item, customer }) => ({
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
        store: {
            ccp: store.ccp,
            ccpKey: store.ccpKey,
        },
    }));
    // تصدير
    const buffer = await (0, excelExport_1.exportBalayage)({
        rows,
        exportDate: new Date(),
    });
    // حفظ الملف (dialog للمستخدم يختار المسار)
    const result = await electron_1.dialog.showSaveDialog({
        title: "حفظ ETAT BALAYAGE",
        defaultPath: node_path_1.default.join(electron_1.app.getPath("documents"), `ETAT_BALAYAGE_${input.month}_${input.year}_${input.jourPrel === 10 ? "J10" : "J30"}.xlsx`),
        filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (result.canceled || !result.filePath) {
        throw new errors_1.BusinessRuleError("تم إلغاء التصدير.");
    }
    node_fs_1.default.writeFileSync(result.filePath, buffer);
    logger_1.logger.info(`[debits] تصدير BALAYAGE: ${result.filePath} (${rows.length} صف)`);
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
async function importRetourFile(input, session) {
    const db = (0, db_1.getDb)();
    // قراءة الملف
    if (!node_fs_1.default.existsSync(input.filePath)) {
        throw new errors_1.NotFoundError("ملف RETOUR غير موجود.");
    }
    const content = node_fs_1.default.readFileSync(input.filePath, "utf-8");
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
    };
    // نسخة احتياطية قبل الاستيراد
    const { backupDatabase } = await Promise.resolve().then(() => __importStar(require("../../lib/backup")));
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
            .from(schema_1.installments)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId), (0, drizzle_orm_1.eq)(schema_1.installments.customerCcpSnapshot, parsed.ccp), (0, drizzle_orm_1.eq)(schema_1.installments.amount, parsed.amount), (0, drizzle_orm_1.eq)(schema_1.installments.dueMonth, parsed.month), (0, drizzle_orm_1.eq)(schema_1.installments.dueYear, parsed.year), (0, drizzle_orm_1.eq)(schema_1.installments.status, "pending")))
            .all();
        if (pendingInstallments.length === 0) {
            result.unmatched++;
            continue;
        }
        // [تقسيم الاقتطاع] استهلاك واحد لواحد لأجزاء التقسيم.
        // إذا كان أحد المطابقات جزء تقسيم → نحدّث جزءًا واحدًا فقط لكل سطر
        // (الأدنى splitIndex ثم الأدنى id)، فأسطر RETOUR المتكررة تستهلك
        // الأجزاء تباعًا. المطابقات العادية (بلا تقسيم) تبقى على السلوك القديم.
        const partMatches = pendingInstallments.filter((i) => i.splitParentId != null);
        const targets = partMatches.length > 0
            ? [
                partMatches.sort((a, b) => (a.splitIndex ?? 0) - (b.splitIndex ?? 0) || a.id - b.id)[0],
            ]
            : pendingInstallments;
        // إذا تطابق عدة أقساط (نفس CCP + مبلغ + شهر):
        // - إذا كلها نفس الحالة → حدّثها جميعًا
        // - إذا حالات مختلفة → علّمها للمراجعة (نحدّث بالحالة الأكثر شيوعًا)
        for (const inst of targets) {
            db.update(schema_1.installments)
                .set({
                status: parsed.status,
                posteReference: parsed.reference,
                processedAt: new Date().toISOString(),
                processedDate: parsed.dateStr,
                updatedAt: new Date().toISOString(),
                version: inst.version + 1,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.installments.id, inst.id))
                .run();
            (0, sync_1.logChange)({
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
    logger_1.logger.info(`[debits] استيراد RETOUR: matched=${result.matched}, unmatched=${result.unmatched}, errors=${result.parseErrors}`);
    return result;
}
function parseRetourLine(line) {
    // 🔧 إصلاح #2: الـ parser متسامح مع أطوال 81/82/83 حرفًا.
    //
    // القسم 7.5 من ProjectAnalysis.md حسم صراحةً أن RETOUR يحوي أسطرًا بأطوال
    // 81 و 83 (إضافة للأساسي 82)، وأن الـ parser يجب أن يتعامل معها بالعرض
    // الأقصى. قبل الإصلاح كان `if (line.length < 82) return null;` يرفض أسطر
    // 81 حرفًا فتُحسب كـ parseErrors بدل معالجتها — يخالف القرار صراحةً.
    //
    // الحد الأدنى المطلوب لاستخراج كل الحقول الحرجة:
    //   CCP [0:10] + Name [10:37] + Amount [37:51] + Date [51:61] = 61 حرفًا.
    // Reference [71:82] اختياري — نأخذه من الموضع 71 حتى نهاية السطر.
    if (line.length < 61)
        return null;
    const ccp = line.substring(0, 10).trim();
    const nameOrStatus = line.substring(10, 37).trim();
    const amountStr = line.substring(37, 51).trim();
    const dateStr = line.substring(51, 61).trim();
    // Reference يبدأ عند الموضع 71. نأخذ حتى نهاية السطر (substring بلا حد أعلى)
    // لقبول الأسطر بطول 81/82/83، ثم trim. Store CCP عند [61:71] غير مستخدم
    // للمطابقة (اكتشاف حرج 1 في القسم 7.5: Store CCP في RETOUR قد يختلف عن
    // ETAT BALAYAGE، فلا يعتمد عليه للمطابقة).
    const reference = line.length > 71 ? line.substring(71).trim() : "";
    // CCP يجب أن يكون 10 أرقام (المطابقة بالكومبو الثلاثي تعتمد عليه).
    // يرفض الأسطر المشوّهة برفق (تُحسب كـ parseErrors في importRetourFile).
    // العيّنة المحلّلة كلها تبدأ بـ 10 أرقام في [0:10]، فلا يُرفض أي سطر سليم.
    if (!/^\d{10}$/.test(ccp))
        return null;
    const amount = parseFloat(amountStr);
    if (isNaN(amount))
        return null;
    // تحليل التاريخ dd/mm/yyyy. العيّنة المحلّلة فيها 17 سطرًا بتواريخ مشوّهة
    // (`//2019`، `//2020`) — تُرفض هنا برفق وتُحسب كـ parseErrors.
    const dateParts = dateStr.split("/");
    if (dateParts.length !== 3)
        return null;
    const day = parseInt(dateParts[0], 10);
    const month = parseInt(dateParts[1], 10);
    const year = parseInt(dateParts[2], 10);
    if (isNaN(day) || isNaN(month) || isNaN(year))
        return null;
    if (month < 1 || month > 12)
        return null;
    // كشف الحالة من حقل الاسم [10:37].
    // العيّنة المحلّلة فيها NORMAL (461) و COMPTE_CLOTURE (1) فقط، لكن نتعامل
    // مع OPPOSITION و REJET أيضًا تحسبًا للسؤال المعلّق #13 (قد تظهر في ملفات
    // RETOUR أخرى حسب الشهر أو في ملف منفصل).
    const upper = nameOrStatus.toUpperCase();
    let status;
    if (upper.includes("COMPTE") && upper.includes("CLOTURE")) {
        status = "account_closed";
    }
    else if (upper.includes("OPPOSITION")) {
        status = "opposition";
    }
    else if (upper.includes("REJET")) {
        status = "rejected";
    }
    else {
        status = "deducted"; // اسم عادي = مقتطع بنجاح
    }
    return {
        ccp,
        amount,
        month,
        year,
        dateStr,
        reference,
        status,
    };
}
// ============================================================
// updateInstallmentStatus — تحديث حالة قسط يدويًا
// ============================================================
async function updateInstallmentStatus(installmentId, status, session) {
    const db = (0, db_1.getDb)();
    const inst = db
        .select()
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.id, installmentId), (0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId)))
        .limit(1)
        .all()[0];
    if (!inst) {
        throw new errors_1.NotFoundError("القسط غير موجود.");
    }
    // [تقسيم الاقتطاع] الأصل المقسّم لا يُعدَّل حالته يدويًا —
    // المسار الصحيح: إلغاء التقسيم أولًا ثم التعديل.
    if (inst.status === "split") {
        throw new errors_1.BusinessRuleError("القسط مقسّم — ألغِ التقسيم أولًا قبل تغيير حالته.");
    }
    db.update(schema_1.installments)
        .set({
        status: status,
        updatedAt: new Date().toISOString(),
        version: inst.version + 1,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.installments.id, installmentId))
        .run();
    (0, sync_1.logChange)({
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
async function splitInstallment(input, session) {
    const db = (0, db_1.getDb)();
    const parent = db
        .select()
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.id, input.installmentId), (0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId)))
        .limit(1)
        .all()[0];
    if (!parent) {
        throw new errors_1.NotFoundError("القسط غير موجود.");
    }
    // الأقساط المعلقة فقط — لم تُرسل للبنك بعد
    if (parent.status !== "pending") {
        throw new errors_1.BusinessRuleError("لا يمكن تقسيم القسط — التقسيم متاح للأقساط المعلقة فقط.");
    }
    // لا تقسيم لجزء مقسّم مسبقًا (تفادي سلاسل التقسيم المتداخلة)
    if (parent.splitParentId != null) {
        throw new errors_1.BusinessRuleError("هذا القسط جزء من تقسيم — لا يمكن تقسيمه مرة أخرى.");
    }
    // مبلغ يجب أن يسمح بأجزاء ≥ 0.01
    const totalCentimes = Math.round(parent.amount * 100);
    if (totalCentimes < input.parts) {
        throw new errors_1.BusinessRuleError("المبلغ صغير جدًا — لا يمكن تقسيمه على هذا العدد من الأجزاء.");
    }
    const baseCentimes = Math.floor(totalCentimes / input.parts);
    const lastCentimes = totalCentimes - baseCentimes * (input.parts - 1);
    const now = new Date().toISOString();
    // عملية ذرّية: إدخال الأجزاء + تعليم الأصل معًا
    db.transaction((tx) => {
        for (let i = 1; i <= input.parts; i++) {
            const partAmount = (i === input.parts ? lastCentimes : baseCentimes) / 100;
            const uuid = (0, sync_1.generateUuid)();
            const created = tx
                .insert(schema_1.installments)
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
            (0, sync_1.logChange)({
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
            .update(schema_1.installments)
            .set({
            status: "split",
            updatedAt: now,
            version: parent.version + 1,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.installments.id, parent.id))
            .returning().get();
        (0, sync_1.logChange)({
            tx,
            uuid: parent.uuid,
            tableName: "installments",
            operation: "update",
            data: updated,
            session,
        });
    });
    logger_1.logger.info(`[debits] تقسيم قسط #${parent.id} (${parent.amount}) إلى ${input.parts} أجزاء`);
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
async function unsplitInstallment(input, session) {
    const db = (0, db_1.getDb)();
    const inst = db
        .select()
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.id, input.installmentId), (0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId)))
        .limit(1)
        .all()[0];
    if (!inst) {
        throw new errors_1.NotFoundError("القسط غير موجود.");
    }
    // تحديد الأصل: إمّا هو نفسه (status="split") أو عبر splitParentId لأي جزء
    const parentId = inst.status === "split" ? inst.id : inst.splitParentId;
    if (parentId == null) {
        throw new errors_1.BusinessRuleError("هذا القسط غير مقسّم أصلًا.");
    }
    const parent = db
        .select()
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.installments.id, parentId), (0, drizzle_orm_1.eq)(schema_1.installments.storeId, session.storeId)))
        .limit(1)
        .all()[0];
    if (!parent || parent.status !== "split") {
        throw new errors_1.NotFoundError("القسط الأصلي المقسّم غير موجود.");
    }
    const parts = db
        .select()
        .from(schema_1.installments)
        .where((0, drizzle_orm_1.eq)(schema_1.installments.splitParentId, parent.id))
        .all();
    if (parts.length === 0) {
        throw new errors_1.BusinessRuleError("لا توجد أجزاء محفوظة لهذا التقسيم.");
    }
    const processed = parts.filter((p) => p.status !== "pending");
    if (processed.length > 0) {
        throw new errors_1.BusinessRuleError("لا يمكن إلغاء التقسيم — بعض الأجزاء عولجت (اقتطاع/رفض). عالجها يدويًا.");
    }
    const now = new Date().toISOString();
    db.transaction((tx) => {
        // حذف الأجزاء (مع تسجيلها في change_log قبل الحذف)
        for (const part of parts) {
            (0, sync_1.logChange)({
                tx,
                uuid: part.uuid,
                tableName: "installments",
                operation: "delete",
                data: part,
                session,
            });
        }
        tx
            .delete(schema_1.installments)
            .where((0, drizzle_orm_1.inArray)(schema_1.installments.id, parts.map((p) => p.id)))
            .run();
        // استعادة الأصل
        const restored = tx
            .update(schema_1.installments)
            .set({
            status: "pending",
            updatedAt: now,
            version: parent.version + 1,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.installments.id, parent.id))
            .returning().get();
        (0, sync_1.logChange)({
            tx,
            uuid: parent.uuid,
            tableName: "installments",
            operation: "update",
            data: restored,
            session,
        });
    });
    logger_1.logger.info(`[debits] إلغاء تقسيم قسط #${parent.id} — استعادة ${parent.amount} وحذف ${parts.length} أجزاء`);
    return { success: true, restoredAmount: parent.amount };
}
