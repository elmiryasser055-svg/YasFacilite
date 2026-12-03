"use strict";
// backend/lib/dateUtils.ts
// YasFacilite — دوال التواريخ لخطة الأقساط.
// مطابق لـ FileAnalysis.md قسم 1.3 (صيغة DFin مؤكدة).
Object.defineProperty(exports, "__esModule", { value: true });
exports.DISPLAY_DASH_FORMAT = exports.DISPLAY_FORMAT = exports.ISO_FORMAT = void 0;
exports.fromIso = fromIso;
exports.toIso = toIso;
exports.toDisplay = toDisplay;
exports.toDisplayDash = toDisplayDash;
exports.fromDisplay = fromDisplay;
exports.computeDFin = computeDFin;
exports.generateDueDates = generateDueDates;
exports.getMonthYear = getMonthYear;
exports.isSameMonthYear = isSameMonthYear;
exports.normalizeCcp = normalizeCcp;
exports.padCcp = padCcp;
const date_fns_1 = require("date-fns");
// ============================================================
// صيغة التواريخ
// ============================================================
// التخزين في DB: ISO 8601 (text).
// العرض في الواجهة: dd/mm/yyyy (متّفق عليه في الجزائر).
// التصدير في ETAT BALAYAGE: dd/mm/yyyy (نص).
exports.ISO_FORMAT = "yyyy-MM-dd";
exports.DISPLAY_FORMAT = "dd/MM/yyyy";
// النموذج الرسمي DEMANDE DE PRELEVEMENT يستعمل dd-mm-yyyy (شرطة).
exports.DISPLAY_DASH_FORMAT = "dd-MM-yyyy";
// ============================================================
// تحويلات
// ============================================================
// ISO string → Date
function fromIso(iso) {
    return (0, date_fns_1.parse)(iso, exports.ISO_FORMAT, new Date());
}
// Date → ISO string (للتخزين)
function toIso(date) {
    return (0, date_fns_1.format)(date, exports.ISO_FORMAT);
}
// Date → display string (dd/mm/yyyy للعرض والتصدير)
function toDisplay(date) {
    return (0, date_fns_1.format)(date, exports.DISPLAY_FORMAT);
}
// Date → display string بصيغة dd-mm-yyyy (للنموذج الرسمي المطبوع).
// النموذج الأصلي EtatDemandePrelev1.rtf يستعمل الشرطة (مثال: 22-04-2023).
function toDisplayDash(date) {
    return (0, date_fns_1.format)(date, exports.DISPLAY_DASH_FORMAT);
}
// display string (dd/mm/yyyy) → Date (للاستيراد من RETOUR)
function fromDisplay(display) {
    const parsed = (0, date_fns_1.parse)(display, exports.DISPLAY_FORMAT, new Date());
    return (0, date_fns_1.isValid)(parsed) ? parsed : null;
}
// ============================================================
// خطة الأقساط — الدوال الحرجة
// ============================================================
// يحسب DFin = DDebut + (Nbr echeance - 1) أشهر.
// قاعدة فبراير: إذا كان jourPrel=30 والشهر فبراير، يُستخدم آخر يوم (28/29).
// مؤكد بالكود (analyze_corrected.py — 15/15 صف تطابق).
function computeDFin(ddebut, nbrEcheance, jourPrel) {
    let dfin = (0, date_fns_1.addMonths)(ddebut, nbrEcheance - 1);
    // قاعدة فبراير ليوم 30
    if (jourPrel === 30 && dfin.getMonth() === 1) {
        // فبراير = month index 1
        dfin = (0, date_fns_1.endOfMonth)(dfin);
    }
    return toDisplay(dfin);
}
// يولّد تواريخ استحقاق الأقساط (N تاريخ).
// كل قسط = ddebut + i أشهر (i = 0..N-1).
// مع تعديل فبراير ليوم 30.
function generateDueDates(ddebut, nbrEcheance, jourPrel) {
    const dates = [];
    for (let i = 0; i < nbrEcheance; i++) {
        let dueDate = (0, date_fns_1.addMonths)(ddebut, i);
        // قاعدة فبراير ليوم 30
        if (jourPrel === 30 && dueDate.getMonth() === 1) {
            dueDate = (0, date_fns_1.endOfMonth)(dueDate);
        }
        dates.push(dueDate);
    }
    return dates;
}
// يستخرج الشهر (1-12) والسنة من تاريخ.
function getMonthYear(date) {
    return {
        month: date.getMonth() + 1, // 1-based
        year: date.getFullYear(),
    };
}
// يطابق شهر/سنة بين تاريخين (للـ RETOUR matching).
function isSameMonthYear(a, b) {
    return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}
// ============================================================
// تطبيع CCP
// ============================================================
// يزيل الأصفار البادئة من CCP للبحث السريع.
function normalizeCcp(ccp) {
    return ccp.replace(/^0+/, "") || "0";
}
// يضمن أن CCP مكوّن من 10 أرقام بأصفار بادئة.
function padCcp(ccp) {
    const cleaned = ccp.replace(/\D/g, "");
    return cleaned.padStart(10, "0");
}
