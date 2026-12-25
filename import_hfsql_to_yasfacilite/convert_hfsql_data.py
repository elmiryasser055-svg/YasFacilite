#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
convert_hfsql_data.py — كود تحويل بيانات النظام القديم (HFSQL / WINDEV) إلى YasFacilite
=======================================================================================

يحوّل ملفات XML المصدّرة من النظام القديم للفئتين معاً في عملية واحدة منظمة:

  NewF10-xml/   →  فئة الاقتطاع (10)  — يوم الاقتطاع 10
  NewF30-xml/   →  فئة الاقتطاع (30)  — يوم الاقتطاع 30

لماذا هذا الكود؟ (نتيجة تشخيص الترحيل القديم بتاريخ 2026-12-10)
----------------------------------------------------------------
التقرير القديم أظهر ثلاث مشاكل حقيقية:
  1) اختلاط وفقدان: ~1200 دوسييه تُخُطّيت برسالة «موجود مسبقاً في القاعدة»
     لأن الفئتين تستعملان نفس ترقيم الدوسييهات (404/2021 موجود في الفئتين)
     والقاعدة لا تقبل نفس (السنة + التسلسل) مرتين.
  2) أقساط خاطئة: 16437 قسطاً نُقلت كلها «معلق» أو «مرفوض» — لا قسط واحد
     «مقتطع»، لأن كود حالة الاقتطاع (EtatX) في أسطر RETOUR لم يُقرأ.
  3) مراجع مشوّهة: عداد 2022 وصل 100602 نتيجة إزاحات غير منظمة.

ماذا يفعل هذا الكود؟
---------------------
التنظيم (منع الاختلاط):
  * مساحة مراجع مستقلة لكل فئة: فئة 10 تحتفظ بمراجعها (404/2021)،
    وفئة 30 تُنقل داخلياً بمساحة 100000+ (100404/2021) وبمرجع ظاهر
    مسبوق ببادئة «F30-» (F30-404/2021) — فلا تعارض إطلاقاً ولا تشويش.
  * كل بند عقد يُربط بفئته في البرنامج الجديد (contract_items.category_id)
    → فلترة شاشة «الأقساط الشهرية» بالفئة تعمل فوراً، وتوجيه CompteB
    في ETAT BALAYAGE يذهب لحساب الفئة الصحيح.
  * الزبائن: الهوية = رقم CCP فقط، والاسم ليس معياراً للمطابقة أبداً —
    نفس CCP يعني نفس الشخص حتى لو اختلفت كتابة الاسم بين السجلات
    والدفعات وأسطر RETOUR. كل CCP يُدخل سجلاً واحداً باحد الأسماء
    المسجلة عليه، وكل الأسماء الأخرى لنفس الحساب تُحفظ في ملاحظات
    الزبون («أسماء أخرى على نفس الحساب»). الأرقام الشكلية للزبائن بلا
    CCP تُبنى بمساحة لكل فئة (فئة 10: 91xxxxxxx — فئة 30: 93xxxxxxx).
  * ملاحظات الزبون تحمل سطراً واضحاً لكل فئة: «[فئة 10] …» / «[فئة 30] …».
  * الدوسييهات بنفس المرجع لزبونين مختلفين: البيانات القديمة تحمل نفس مرجع
    الدوسييه لعدة زبائن (72 حالة في فئة 10 و59 في فئة 30 — مثال: 26051/2026
    موجود لزبونين بـ CCP مختلفين). كل سجل يُنقل كعقد مستقل، وأسطر RETOUR
    ودفعاته تُوزَّع على العقود حسب الزبون (الدفعات بـ IDAchats ثم IDClients
    ثم CCP، وأسطر RETOUR بـ pCCP) لا بالمرجع وحده — فلا تظهر دفعة زبون
    تحت عقد زبون آخر. المرجع الظاهر للسجلات الإضافية يُميَّز بلاحقة
    (-2، -3…) لأن البرنامج يشترط مرجعاً ظاهراً فريداً، والأصلي محفوظ.

الاكتمال (لا فقدان) — بلا تضخيم:
  * كل دوسييه في AchatsLST يُنقل — لا تخطي بسبب التعارض (الإزاحة التلقائية
    تحل التعارض، والمرجع القديم يُحفظ في ملاحظات العقد).
  * كل حدث اقتطاع فعلي (سطر EtatX=1 أو دفعة بلا سطر نجاح) يُنقل ويُسند
    بالترتيب على أقساط الدوسييه مع تاريخ الاقتطاع الحقيقي، وما تعذّر ربطه
    بدوسييه يُنقَذ لصاحب الحساب عبر pCCP — يلحق بقسط عقد الزبون إن عُرف
    العقد من (تسلسل المرجع + الزبون)، وإلا فالمبلغ يُسجّل دفعة نقدية على
    الزبون. وكل دفعة (ReglementLST) تُنقل ضمن حدثها — لا مال يختفي بصمت.
  * أسطر المحاولات الفاشلة (EtatX=0 — تتكرر شهرياً في ملفات BALAYAGE
    حتى يُسدّد القسط) لا تُنشئ أقساطاً ولا دفعات — تُحصى في التقرير فقط،
    كي لا يظهر زبون «متمّم» لم يسدّد بعد ولا دفعات لم يقم بها.
  * مطابقة المتبقيات (القديم مقابل المحسوب) لكل زبون في تقرير مستقل.

حالات الاقتطاع (دلالة EtatX المصحّحة بعد تحقق إحصائي على كامل البيانات):
  * EtatX في أسطر RETOUR: 1=مقتطع فعلاً، 0=محاولة فاشلة لم تُقتطع.
    الدليل: كل سجل دفعة (ReglementLST) يقابله سطر EtatX=1 بنسبة ~100%
    (17105 دفعة في فئة 10 كلها EtatX=1)، ومجموع مبالغ أسطر EtatX=1 يطابق
    TotalReg وNBEchREG للدوسييه في ~80-85% من الحالات، ومجموع EtatX=1
    لكل دفعة TextLST يطابق Montant0 في ~84% — بينما EtatX=0 يطابقها في
    ~26-44% فقط. كما أن أسطر EtatX=0 تتكرر لنفس الدوسييه شهوراً بعد
    نهاية خطته — وهي إذن محاولات شهرية متكررة لا أقساط جديدة.
    تنبيه: النسخ السابقة من هذا الكود عكست القيم (0=مقتطع) فجعلت زبائن
    كثيرين «متمّمين» خطأً وسجّلت لهم دفعات اقتطاع وهمية عن محاولات فاشلة
    (مثال: TAGHITI YOUNES متبقيه الحقيقي 131840 ظهر صفراً مع دفعات
    لم يقم بها) — هذه النسخة مصححة ولا تعتمد على ما قبلها.
  * دفعات الاقتطاع المسجّلة في «سجل الدفعات» هي الآن للأحداث المقتطعة
    فعلاً فقط (EtatX=1 أو دفعة ReglementLST بلا سطر نجاح) ببادئة وصل
    OLDx-R<IDTextLIG> / OLDx-G<IDReglement> — محاولات EtatX=0 لا تُنشئ
    أي دفعة.
  * عدد الأقساط المقتطعة للدوسييه = NbEchINI - NbEchRST (العداد الرسمي
    للنظام القديم، يطابق محاسبته في 85-94% من الدوسييهات)، يُستكمل
    بأدلة EtatX=1 وDفعات ReglementLST، وبسقف المال المستلم
    (TotalAchat - TotalReste) / MntPrelev — فلا يظهر دوسييه متمّماً
    ولا ديناً وهمياً حتى لو كانت عداداته فاسدة.
  * الأقساط تُسدّد بالترتيب (FIFO): الحدث المصرفي رقم k يُسند للقسط k
    مع تاريخ الاقتطاع الحقيقي في processed_date — لأن النظام القديم
    يقتطع الأقساط المتأخرة بالتتابع كلما توفر الرصيد، ولا يوجد في
    بياناته ربط مباشر بين الحدث والشهر الاسمي للقسط.
  * إصلاح ختامي: الأقساط المعلقة للعقود التي لم تنتهِ تُعاد جدولتها شهراً
    بشهر بدءاً من الشهر الحالي (أو --start) فتظهر فوراً في الشاشة وتدخل
    BALAYAGE، وتُزامن حالات العقود والبنود مع الواقع — مع استثناء العقود
    الجارية من TextLIG (علامة [دوسييه جارٍ من TextLIG]) فلا تُقلب
    إلى «منتهٍ» ما دام اقتطاعها مستمراً حتى الشهر الحالي.

استبدال البيانات القديمة المعطوبة:
  القاعدة التي سبق استيرادها بالسكربتات القديمة تحتوي بيانات مختلطة
  وناقصة. الخيار --replace يمسح بيانات النشاط للمحل (زبائن/عقود/بنود/
  أقساط/دفعات/عدادات مراجع) ويعيد التحويل من الصفر بشكل نظيف. تُنشأ
  نسخة احتياطية تلقائية قبل أي مسح. الفئات والمستخدمون والأجهزة والإعدادات
  لا تُمس. اطلب التأكيد تفاعلياً أو مرّر --yes.

الملفات المطلوبة في كل مجلد فئة (NewF10-xml / NewF30-xml):
  ClientsLST.xml     الزبائن                 (إلزامي)
  AchatsLST.xml      العقود / الدوسييهات     (إلزامي)
  TextLIG.xml        أسطر الاقتطاع RETOUR    (إلزامي)
  ReglementLST.xml   الدفعات المسجلة         (إلزامي)
  LigneAchat.xml     أسطر الأجهزة            (اختياري — أسماء الأجهزة)
  ArticlesLST.xml    كتالوج الأجهزة          (اختياري — يخدم LigneAchat)

التقارير الناتجة (في مجلد المصدر افتراضياً):
  convert_report.csv     كل ملاحظات الترحيل سطراً بسطر (مع عمود الفئة)
  convert_balances.csv   مطابقة المتبقيات لكل زبون (القديم مقابل المحسوب)
  convert_monthly.csv    حالة الدفع الشهرية لكل فئة: شهر/سنة × حالة
  convert_fix.csv        تفصيل إعادة جدولة الأقساط المعلقة

الاستعمال:
  python convert_hfsql_data.py --db path/app.sqlite --dry-run
  python convert_hfsql_data.py --db path/app.sqlite
  python convert_hfsql_data.py --db app.sqlite --replace --yes
  python convert_hfsql_data.py --db app.sqlite --start 2026-12 --revive-rejected
  python convert_hfsql_data.py --db app.sqlite --fix-only --dry-run

لا يحتاج أي مكتبة خارجية (Python 3.8+ فقط). عند أي خطأ يُتراجع عن كل شيء.
"""
import argparse
import calendar
import csv
import json
import re
import shutil
import sqlite3
import sys
import uuid
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

# ---------------------------------------------------------------- إعدادات عامة
SEQ_NS = 100000            # مساحة مراجع فئة 30 (وكل إزاحة تلقائية إضافية)
TLIG_SEQ_BASE = 500001     # تسلسلات الدوسييهات الموجودة في TextLIG فقط (FP…)
MIG_USER = "migration"     # مستخدم الترحيل (معطل — لا يمكنه الدخول)
DEFAULT_SRC = "import_hfsql_to_yasfacilite"

# علامة العقد الجاري القادم من TextLIG فقط: آخر اقتطاع له في الشهر الحالي
# أو السابق — يُبقى نشطاً حتى لو اقتُطعت كل الأسطر المعروفة، ولا تقلب خطوة
# الإصلاح حالته إلى «منتهٍ» (مشكلة زبائن مثل DEKAR MOHAMED).
ONGOING_TAG = "[دوسييه جارٍ من TextLIG]"

# تعريف الفئتين — المصدر والمساحات
CATEGORY_DEFS = [
    dict(code="10", folder="NewF10-xml", default_name="فئة 10",
         default_jour=10, seq_shift=0, ref_prefix="", receipt_prefix="OLD10-",
         ph_digit="1", marker="newf10_import_done"),
    dict(code="30", folder="NewF30-xml", default_name="فئة 30",
         default_jour=30, seq_shift=SEQ_NS, ref_prefix="F30-",
         receipt_prefix="OLD30-", ph_digit="3", marker="newf30_import_done"),
]

# كود الحالة في النظام القديم (EtatX) — الدلالة المصحّحة بعد تحقق إحصائي:
#   1 = قسط اقتُطع فعلاً (له سجل دفعة مطابق في ReglementLST غالباً)
#   0 = محاولة اقتطاع لم تنجح (فشل بنك/رصيد غير كافٍ) — تُعاد كل شهر حتى السداد
#   2/5 غير موجودة في البيانات الحالية (احتياطاً: معارضة/حساب مغلق — بلا مال)
# تنبيه: نسخ سابقة من هذا الكود عكست القيم (0=مقتطع) فجعلت زبائن كثيرين
# «متمّمين» خطأً وأنشأت لهم دفعات وهمية — لا تعتمد عليها.
ETAT_PAID = 1
ETAT_TXT = {1: "مقتطع", 0: "محاولة فاشلة", 2: "معارضة", 5: "حساب مغلق"}

# ---- إصلاح الأقساط المعلقة وحالات العقود (خطوة ختامية بعد التحويل)
OWED_STATUSES = ("pending", "rejected", "opposition", "account_closed")
REVIVABLE = ("rejected",)
NEVER_REVIVE = ("opposition", "account_closed")

STATUS_AR = {
    "deducted": "مقتطع",
    "pending": "معلق",
    "rejected": "مرفوض",
    "opposition": "معارضة",
    "account_closed": "حساب مغلق",
    "manual_paid": "دفع يدوي",
    "split": "مقسّم",
}
STATUS_ORDER = ["deducted", "pending", "manual_paid",
                "rejected", "opposition", "account_closed"]

REQUIRED_FILES = ["ClientsLST.xml", "AchatsLST.xml", "TextLIG.xml", "ReglementLST.xml"]
OPTIONAL_FILES = ["LigneAchat.xml", "ArticlesLST.xml", "TextLST.xml"]

CUSTOMER_COLS = ["uuid", "store_id", "first_name", "last_name", "ccp", "ccp_key",
                 "ccp_normalized", "phone", "address", "notes", "is_active",
                 "created_at", "updated_at", "deleted_at", "version", "device_id"]
PAYMENT_COLS = ["uuid", "store_id", "customer_id", "contract_item_id",
                "installment_id", "amount", "payment_method", "payment_date",
                "receipt_number", "notes", "created_by", "created_at",
                "updated_at", "deleted_at", "version", "device_id"]

# جميع مفاتيح الاستيراد السابقة التي يزيلها --replace
OLD_MARKERS = ("newf10_import_done", "newf30_import_done", "hfsql_import_done",
               "import_hfsql_done", "newf30_shifted_years")


def issue(all_issues, cat, kind, ident, name, detail):
    all_issues.append((cat, kind, str(ident), name, detail))


# ---------------------------------------------------------------- أدوات عامة
def clean(s):
    if s is None:
        return ""
    return re.sub(r"\s+", " ", s.replace("\\n", " ")).strip()


def num(s, default=0.0):
    """يقرأ رقماً قد يأتي بصيغة '1,5' أو '20099,0' أو فارغاً."""
    if s is None:
        return default
    s = str(s).strip().replace("\u00a0", "").replace(" ", "")
    if not s:
        return default
    s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return default


def inum(s, default=0):
    return int(num(s, default))


def parse_date(s):
    """M/D/YYYY أو YYYY-MM-DD -> 'YYYY-MM-DD' وإلا None."""
    s = clean(s)
    if not s:
        return None
    m = re.match(r"^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})$", s)
    if not m:
        return None
    a, b, c = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if a > 31:                       # YYYY-MM-DD
        y, mo, d = a, b, c
    else:                            # M/D/YYYY
        y, mo, d = c, a, b
    if y < 100:
        y += 2000
    try:
        return datetime(y, mo, d).strftime("%Y-%m-%d")
    except ValueError:
        return None


def now_ts():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def new_uuid():
    return str(uuid.uuid4())


def build_insert(table, cols, literals=None):
    """يبني جملة INSERT بأمان: كل عمود بلا قيمة حرفية يصبح ?."""
    lits = literals or {}
    vals = ", ".join(lits.get(c, "?") for c in cols)
    return f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({vals})"


def ccp_digits(raw):
    return re.sub(r"\D", "", raw or "")


def norm_ccp(digits):
    """CCP المخزَّن: 10 أرقام بأصفار بادئة (نفس صيغة RETOUR)؛ الأطول يُحفظ كما هو."""
    if not digits:
        return ""
    return digits if len(digits) > 10 else digits.zfill(10)


def due_str(y, m, jour):
    """تاريخ استحقاق: يوم jour من الشهر y-m (مع تقييد اليوم بطول الشهر)."""
    jour = max(1, min(31, jour))
    d = min(jour, calendar.monthrange(y, m)[1])
    return f"{y:04d}-{m:02d}-{d:02d}"


def add_months_ym(y, m, n):
    t = y * 12 + (m - 1) + n
    y2, m2 = divmod(t, 12)
    return y2, m2 + 1


def ym_index(y, m):
    return y * 12 + (m - 1)


def parse_ym(s):
    """'YYYY-MM' -> (y, m) وإلا None."""
    try:
        a, b = str(s).strip().split("-")
        y, m = int(a), int(b)
    except (ValueError, AttributeError):
        return None
    if not (2000 <= y <= 2100 and 1 <= m <= 12):
        return None
    return y, m


def fmt_ym(y, m):
    return f"{m:02d}/{y}"


def default_anchor(start_arg):
    """شهر بدء الإصلاح: --start YYYY-MM أو الشهر الحالي."""
    anchor = parse_ym(start_arg) if start_arg else None
    if start_arg and anchor is None:
        sys.exit("صيغة --start يجب أن تكون YYYY-MM مثل 2026-12")
    if anchor is None:
        t = datetime.now()
        anchor = (t.year, t.month)
    return anchor


def san_year(y, fallback):
    """سنة مستحيلة في النظام القديم (خطأ إدخال مثل 2202) -> السنة البديلة."""
    now_y = datetime.now().year
    if y > now_y + 1 or y < 1990:
        return fallback
    return y


def strip_m_prefix(name):
    """'M.BRAHIMI ALI' -> 'BRAHIMI ALI' (أسطر RETOUR تحمل بادئة M.)."""
    return re.sub(r"^M\.\s*", "", name or "").strip()


def load_xml(path):
    """قراءة ملف XML متسامح: يدعم WINDEV_TABLE الكامل أو أجزاء Table_Contenu."""
    data = path.read_bytes()
    root = None
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        text = data.decode("utf-8-sig", errors="replace")
        m = re.search(r"<WINDEV_TABLE\b[\s\S]*</WINDEV_TABLE>", text)
        candidates = [m.group(0)] if m else []
        if not candidates:
            frags = re.findall(r"<Table_Contenu\b[^>]*>[\s\S]*?</Table_Contenu>", text)
            if frags:
                candidates.append("<__root__>" + "".join(frags) + "</__root__>")
        for cand in candidates:
            try:
                root = ET.fromstring(cand)
                break
            except ET.ParseError:
                continue
    if root is None:
        raise ValueError(f"تعذّرت قراءة الملف: {path}")
    recs = []
    for el in root.iter():
        if el.tag != "Table_Contenu":
            continue
        rec = {}
        for c in el:
            if c.tag not in rec:
                rec[c.tag] = (c.text or "").strip()
        recs.append(rec)
    return recs


def parse_dossier(ref):
    """'404/2021' -> (404, 2021) وإلا None."""
    m = re.match(r"^\s*(\d+)\s*/\s*(\d+)\s*$", ref or "")
    if not m:
        return None
    seq = int(m.group(1))
    year = int(m.group(2))
    if year < 100:
        year += 2000
    return seq, year


# ================================================================
# إصلاح الأقساط المعلقة وحالات العقود — خطوة ختامية بعد التحويل
# ================================================================
def compute_pending_fix(cur, store_id, anchor, revive):
    """يحسب إعادة جدولة الأقساط المعلقة ومزامنة حالات العقود دون أي كتابة."""
    a_idx = ym_index(*anchor)
    rows = cur.execute(
        """SELECT id, contract_id, contract_item_id, customer_id, customer_name_snapshot,
                  customer_ccp_snapshot, reference, amount, status, jour_prel,
                  due_date, due_month, due_year, sort_order
           FROM installments
           WHERE store_id=? AND deleted_at IS NULL AND status!='split'""",
        (store_id,)).fetchall()
    cols = ("id", "contract_id", "item_id", "customer_id", "name", "ccp", "reference",
            "amount", "status", "jour", "due", "m", "y", "sort")
    insts = [dict(zip(cols, r)) for r in rows]

    by_contract = defaultdict(list)
    by_item = defaultdict(list)
    for i in insts:
        by_contract[i["contract_id"]].append(i)
        by_item[i["item_id"]].append(i)

    contracts = {r[0]: {"status": r[1], "ref": None, "notes": r[2] or ""}
                 for r in cur.execute(
                     "SELECT id, status, notes FROM contracts WHERE store_id=?", (store_id,))}
    # عقود جارية من TextLIG (علامة ONGOING_TAG): لا تُقلب إلى «منتهٍ» —
    # اقتطاعها مستمر حتى الشهر الحالي حتى لو اقتُطعت كل الأسطر المعروفة.
    ongoing_contracts = {cid for cid, c in contracts.items()
                         if ONGOING_TAG in c["notes"]}
    for r in cur.execute(
            """SELECT DISTINCT ci.contract_id, ci.reference
               FROM contract_items ci WHERE ci.store_id=? AND ci.deleted_at IS NULL""",
            (store_id,)):
        if r[0] in contracts and contracts[r[0]]["ref"] is None:
            contracts[r[0]]["ref"] = r[1]
    item_status = {r[0]: r[1] for r in cur.execute(
        "SELECT id, status FROM contract_items WHERE store_id=? AND deleted_at IS NULL",
        (store_id,))}

    inst_updates = {}
    item_dfin = {}
    flips_contract = []
    flips_item = []
    csv_rows = []
    moved_contracts = set()
    n_moved = n_kept = 0
    owed_other_amount = 0.0
    owed_other_contracts = set()
    upcoming = defaultdict(lambda: [0, 0.0])

    def queue_inst(i, ndue=None, nm=None, ny=None, nstatus=None):
        u = inst_updates.setdefault(i["id"], {"due": None, "status": None})
        if ndue:
            u["due"] = (ndue, nm, ny)
        if nstatus:
            u["status"] = nstatus

    for cid, ilist in sorted(by_contract.items()):
        if revive:
            for i in ilist:
                if i["status"] in REVIVABLE:
                    i["status"] = "pending"
                    queue_inst(i, nstatus="pending")
                    csv_rows.append(["إحياء مرفوض", i["id"], i["reference"], i["name"],
                                     i["ccp"], round(i["amount"] or 0, 2),
                                     "rejected -> pending", i["due"], i["due"],
                                     "مرفوض بلا دفعة — أُعيد لدورية الاقتطاع"])

        pending = [i for i in ilist if i["status"] == "pending"]
        other_owed = [i for i in ilist if i["status"] in NEVER_REVIVE] + \
                     ([] if revive else [i for i in ilist if i["status"] == "rejected"])
        for i in other_owed:
            owed_other_amount += i["amount"] or 0
            owed_other_contracts.add(cid)
        paid_n = sum(1 for i in ilist if i["status"] in ("deducted", "manual_paid"))

        if pending:
            pending.sort(key=lambda i: (i["y"], i["m"], i["sort"], i["id"]))
            if ym_index(pending[0]["y"], pending[0]["m"]) < a_idx:
                for k, i in enumerate(pending):
                    ny, nm = add_months_ym(anchor[0], anchor[1], k)
                    ndue = due_str(ny, nm, i["jour"] if 1 <= (i["jour"] or 0) <= 31 else 10)
                    old_due = i["due"]
                    if old_due != ndue:
                        queue_inst(i, ndue=ndue, nm=nm, ny=ny)
                        csv_rows.append(["إعادة جدولة", i["id"], i["reference"], i["name"],
                                         i["ccp"], round(i["amount"] or 0, 2), i["status"],
                                         old_due, ndue, f"الدوسييه {i['reference']}"])
                    i["due"], i["m"], i["y"] = ndue, nm, ny
                    if i["item_id"] in item_status:
                        item_dfin[i["item_id"]] = ndue
                    mm = upcoming[ym_index(ny, nm)]
                    mm[0] += 1
                    mm[1] += i["amount"] or 0
                n_moved += len(pending)
                moved_contracts.add(cid)
            else:
                n_kept += 1
                for i in pending:
                    mm = upcoming[ym_index(i["y"], i["m"])]
                    mm[0] += 1
                    mm[1] += i["amount"] or 0

        owed_n = len(pending) + len(other_owed)
        want = "active" if owed_n > 0 else ("completed" if paid_n > 0 else None)
        if want and cid in contracts and cid not in ongoing_contracts \
                and contracts[cid]["status"] in ("active", "completed") \
                and contracts[cid]["status"] != want:
            flips_contract.append((cid, contracts[cid]["status"], want))
            contracts[cid]["status"] = want

    ongoing_items = {i["item_id"] for i in insts if i["contract_id"] in ongoing_contracts}
    for iid, ilist in sorted(by_item.items()):
        if iid not in item_status or item_status[iid] not in ("active", "completed"):
            continue
        if iid in ongoing_items:
            continue
        owed_n = sum(1 for i in ilist if i["status"] in OWED_STATUSES)
        paid_n = sum(1 for i in ilist if i["status"] in ("deducted", "manual_paid"))
        want = "active" if owed_n > 0 else ("completed" if paid_n > 0 else None)
        if want and item_status[iid] != want:
            flips_item.append((iid, item_status[iid], want))
            item_status[iid] = want

    return {
        "inst_updates": inst_updates, "item_dfin": item_dfin,
        "flips_contract": flips_contract, "flips_item": flips_item,
        "csv_rows": csv_rows, "contracts": contracts,
        "stats": {
            "contracts_with_pending": sum(
                1 for ilist in by_contract.values()
                if any(i["status"] == "pending" for i in ilist)),
            "moved_contracts": moved_contracts, "n_moved": n_moved, "n_kept": n_kept,
            "owed_other_amount": owed_other_amount,
            "owed_other_contracts": owed_other_contracts,
            "upcoming": dict(upcoming),
            "revived": sum(1 for r in csv_rows if r[0] == "إحياء مرفوض"),
            "total_installments": len(insts),
        },
    }


def fix_has_changes(data):
    return bool(data["inst_updates"] or data["flips_contract"]
                or data["flips_item"] or data["item_dfin"])


def apply_pending_fix(cur, data, store_id, anchor, ts):
    """ينفذ تحديثات الإصلاح داخل معاملة المُستدعي + يسجل أثراً في audit_log."""
    for iid, u in data["inst_updates"].items():
        sets, vals = [], []
        if u["due"]:
            ndue, nm, ny = u["due"]
            sets += ["due_date=?", "due_month=?", "due_year=?"]
            vals += [ndue, nm, ny]
        if u["status"]:
            sets.append("status=?")
            vals.append(u["status"])
        sets += ["updated_at=?", "version=version+1"]
        vals += [ts, iid]
        cur.execute(f"UPDATE installments SET {', '.join(sets)} WHERE id=?", vals)
    for iid, ndue in data["item_dfin"].items():
        cur.execute("UPDATE contract_items SET dfin=?, updated_at=?, version=version+1 WHERE id=?",
                    (ndue, ts, iid))
    for cid, old, new in data["flips_contract"]:
        cur.execute("UPDATE contracts SET status=?, updated_at=?, version=version+1 WHERE id=?",
                    (new, ts, cid))
    for iid, old, new in data["flips_item"]:
        cur.execute("UPDATE contract_items SET status=?, updated_at=?, version=version+1 WHERE id=?",
                    (new, ts, iid))
    st = data["stats"]
    cur.execute(
        """INSERT INTO audit_log (store_id, user_id, action, entity_type, entity_id, details, created_at)
           VALUES (?, NULL, ?, ?, NULL, ?, ?)""",
        (store_id, "data.fix_pending", "migration",
         json.dumps({"anchor": fmt_ym(*anchor),
                     "moved_installments": st["n_moved"],
                     "moved_contracts": len(st["moved_contracts"]),
                     "status_flips": len(data["flips_contract"]),
                     "item_status_flips": len(data["flips_item"]),
                     "revived_rejected": st["revived"]}, ensure_ascii=False), ts))


def print_fix_report(data, anchor, dry_run=False):
    """قسم تقرير الإصلاح في الطرفية."""
    st = data["stats"]
    print()
    print("=== إصلاح العقود غير المنتهية (الأقساط المعلقة) — الفئتان معاً ===")
    print(f"عقود عليها أقساط معلقة (لم تنتهِ): {st['contracts_with_pending']}")
    print(f"عقود أعيدت جدولتها لتبدأ من {fmt_ym(*anchor)}: {len(st['moved_contracts'])}")
    print(f"أقساط أعيدت جدولتها: {st['n_moved']}")
    print(f"عقود مواعيدها المعلقة مستقبلية سليمة — لم تُمس: {st['n_kept']}")
    if data["flips_contract"]:
        to_active = sum(1 for c in data["flips_contract"] if c[2] == "active")
        to_completed = sum(1 for c in data["flips_contract"] if c[2] == "completed")
        print(f"حالات العقود المعدلة: {len(data['flips_contract'])} "
              f"(إلى نشط: {to_active} — إلى منتهٍ: {to_completed}) + بنود: {len(data['flips_item'])}")
    if st["owed_other_contracts"]:
        print(f"[تنبيه] {len(st['owed_other_contracts'])} عقداً ما زالت مدينة بمبالغ عبر "
              f"مرفوض/معارضة/حساب مغلق ({st['owed_other_amount']:g} دج) ولن تدخل BALAYAGE:")
        print("  - المرفوض: أعد التشغيل بـ --revive-rejected لإرجاعها لدورية الاقتطاع")
        print("  - المعارضة/الحساب المغلق: تُحصّل يدوياً من شاشة الدفعات")
    upcoming = st["upcoming"]
    if upcoming:
        print("\n--- الأقساط المعلقة بعد الإصلاح — أشهر الاقتطاع القادمة ---")
        print(f"{'الشهر':<9}{'الأقساط':>8}{'المبلغ (دج)':>14}")
        shown = 0
        for idx in sorted(upcoming):
            if shown >= 12:
                break
            y, mm = divmod(idx, 12)
            mm += 1
            cnt, amt = upcoming[idx]
            print(f"{fmt_ym(y, mm):<9}{cnt:>8}{amt:>14.0f}")
            shown += 1
        if len(upcoming) > 12:
            print(f"  ... و{len(upcoming) - 12} شهراً أخرى (التفصيل في تقرير CSV)")
    if dry_run:
        print("\n[تجربة] التواريخ أعلاه معاينة فقط — أعد التشغيل بدون --dry-run للحفظ.")


def write_fix_csv(data, path):
    """تقرير الإصلاح سطراً بسطر."""
    with open(path, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["نوع العملية", "المعرف", "المرجع", "الزبون", "CCP",
                    "المبلغ", "الحالة", "التاريخ القديم", "التاريخ الجديد", "ملاحظة"])
        w.writerows(data["csv_rows"])
        for cid, old, new in data["flips_contract"]:
            w.writerow(["تغيير حالة العقد", cid,
                        (data["contracts"].get(cid) or {}).get("ref") or "",
                        "", "", "", f"{old} -> {new}", "", "",
                        "مزامنة حالة العقد مع أقساطه"])
        for iid, old, new in data["flips_item"]:
            w.writerow(["تغيير حالة البند", iid, "", "", "", "",
                        f"{old} -> {new}", "", "", "مزامنة حالة بند العقد"])


# ================================================================
# --replace: مسح بيانات النشاط للمحل وإعادة التحويل من الصفر
# ================================================================
def replace_business_data(cur, store_id):
    """يمسح بيانات النشاط المتراكمة من محاولات الاستيراد السابقة للمحل فقط.
    لا يُمس: stores / users / devices / categories / app_settings / license."""
    wiped = {}
    for table in ("installments", "payments", "contract_items", "contracts", "customers"):
        n = cur.execute(f"SELECT COUNT(*) FROM {table} WHERE store_id=?", (store_id,)).fetchone()[0]
        cur.execute(f"DELETE FROM {table} WHERE store_id=?", (store_id,))
        wiped[table] = n
    # سجل المزامنة والعدادات — إعادة للصفر حتى تبدأ المراجع والترقيم نظيفاً
    cur.execute("DELETE FROM change_log WHERE store_id=?", (store_id,))
    cur.execute("UPDATE reference_sequences SET next_sequence=1 WHERE store_id=?", (store_id,))
    cur.execute("UPDATE reference_allocations SET next_sequence=1, exhausted_at=NULL"
                " WHERE store_id=?", (store_id,))
    # مفاتيح الاستيرادات القديمة — تُزال حتى يُسمح بإعادة التحويل
    for key in OLD_MARKERS:
        cur.execute("DELETE FROM app_settings WHERE key=?", (key,))
    return wiped


def fix_only_main(args):
    """وضع --fix-only: إصلاح قاعدة محوّلة سابقاً بهذا الكود دون إعادة التحويل."""
    anchor = default_anchor(args.start)
    print(f"قاعدة البيانات: {args.db}")
    print("[وضع التجربة] لن يُحفظ أي تغيير." if args.dry_run
          else "وضع الإصلاح فقط (--fix-only) — بلا تحويل.")
    if not args.dry_run:
        bak = f"{args.db}.bak-{datetime.now():%Y%m%d-%H%M%S}"
        shutil.copy2(args.db, bak)
        print(f"نسخة احتياطية: {bak}")

    con = sqlite3.connect(args.db, isolation_level=None)
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    cur = con.cursor()
    if args.store_id:
        row = cur.execute("SELECT id, name FROM stores WHERE id=?", (args.store_id,)).fetchone()
    else:
        row = cur.execute("SELECT id, name FROM stores ORDER BY id LIMIT 1").fetchone()
    if not row:
        sys.exit("لا يوجد محل في قاعدة البيانات.")
    store_id, store_name = row
    print(f"المحل: #{store_id} {store_name}")
    print(f"شهر بدء الاقتطاع: {fmt_ym(*anchor)}")

    data = compute_pending_fix(cur, store_id, anchor, args.revive_rejected)
    print_fix_report(data, anchor, dry_run=args.dry_run)

    if not fix_has_changes(data):
        print("\nلا يوجد شيء لإصلاحه — كل شيء على ما يرام.")
        con.close()
        return

    con.execute("BEGIN")
    try:
        apply_pending_fix(cur, data, store_id, anchor, now_ts())
        if args.dry_run:
            con.execute("ROLLBACK")
            print("\n[تجربة] تم التراجع عن كل شيء، لم يُحفظ أي تغيير.")
        else:
            fk = cur.execute("PRAGMA foreign_key_check").fetchall()
            if fk:
                con.execute("ROLLBACK")
                sys.exit(f"خطأ سلامة مراجع ({len(fk)} سجل) — تم التراجع عن كل شيء.")
            con.execute("COMMIT")
            print("\nتم الحفظ بنجاح.")
    except SystemExit:
        try:
            con.execute("ROLLBACK")
        except sqlite3.OperationalError:
            pass
        raise
    except Exception:
        try:
            con.execute("ROLLBACK")
            print("\nحدث خطأ، تم التراجع عن كل شيء ولم يتغير شيء في القاعدة.")
        except sqlite3.OperationalError:
            pass
        raise
    finally:
        con.close()

    write_fix_csv(data, args.fix_report)
    print(f"تقرير الإصلاح: {args.fix_report}")


# ================================================================
# استيراد فئة واحدة كاملة (زبائن + عقود + أقساط + دفعات)
# ================================================================
def import_category(cur, args, cfg, store_id, shared, ts):
    """يحوّل مجلد فئة واحدة (NewF10-xml أو NewF30-xml) إلى القاعدة.

    shared — حالة مشتركة بين الفئتين داخل نفس المعاملة:
      existing_ccp  : dict ccp -> customer_id — معيار الهوية الوحيد عند الإدخال
      cust_meta     : dict customer_id -> {ccp, key, name} (لـ snapshots الأقساط)
      merge_notes   : dict customer_id -> [أسطر ملاحظات إضافية للدفع في نهاية الفئة]
      alt_names     : dict customer_id -> set أسماء أخرى مسجلة على نفس الحساب
      all_issues    : قائمة تقرير الملاحظات المشترك (مع عمود الفئة)
      all_balances  : قائمة مطابقة المتبقيات المشتركة
      monthly       : dict فئة -> إحصاء شهري
      years_seen    : dict سنة -> أعلى تسلسل فئة 10 (لعدادات المراجع)
    """
    cat_label = f"فئة {cfg['code']}"
    src = Path(args.src) / cfg["folder"]
    all_issues = shared["all_issues"]
    monthly = shared["monthly"][cat_label]

    def issue_cat(kind, ident, name, detail):
        issue(all_issues, cat_label, kind, ident, name, detail)

    def owed_add(cust_id, delta):
        """تحديث المديونية المحسوبة للزبون (تراكمي + خاص بهذه الفئة للتقارير)."""
        if not delta:
            return
        shared["owed_by_cust"][cust_id] = \
            shared["owed_by_cust"].get(cust_id, 0.0) + delta
        oc = shared["owed_by_cat"].setdefault(cat_label, {})
        oc[cust_id] = oc.get(cust_id, 0.0) + delta

    print(f"\n--- {cat_label} ({cfg['folder']}) ---")
    clients = load_xml(src / "ClientsLST.xml")
    achats = load_xml(src / "AchatsLST.xml")
    lignes = load_xml(src / "TextLIG.xml")
    reglements = load_xml(src / "ReglementLST.xml")
    # TextLST — أمهات دفعات الاقتطاع المكمّلة لـ TextLIG: كل سطر RETOUR يشير
    # بـ IDTextLST إلى سجل الدفعة (اسم ملف الاقتطاع، تاريخه، ومجاميعه
    # Montant0/1/2/Gen) — تُستعمل للتدقيق ولإكمال الناقص من الأسطر.
    tlst = load_xml(src / "TextLST.xml") if (src / "TextLST.xml").exists() else []
    tst_by_id = {clean(t.get("IDTextLST")): t for t in tlst if clean(t.get("IDTextLST"))}
    articles = load_xml(src / "ArticlesLST.xml") if (src / "ArticlesLST.xml").exists() else []
    ligne_achat = load_xml(src / "LigneAchat.xml") if (src / "LigneAchat.xml").exists() else []
    print(f"  زبائن={len(clients)} دوسييهات={len(achats)} "
          f"أسطر RETOUR={len(lignes)} دفعات={len(reglements)} دفعات TextLST={len(tlst)}"
          + (f" أجهزة={len(articles)} أسطر أجهزة={len(ligne_achat)}"
             if articles or ligne_achat else ""))

    def line_date(l):
        """تاريخ سطر RETOUR الفعلي: pDate ثم تاريخ الدفعة الأم في TextLST."""
        d = parse_date(l.get("pDate"))
        if d:
            return d
        t = tst_by_id.get(clean(l.get("IDTextLST")))
        return parse_date(t.get("DateX")) if t else None

    def line_ym(l):
        """شهر سطر RETOUR: AnneeX/MoisX ثم pDate ثم شهر الدفعة الأم TextLST."""
        y, mth = inum(l.get("AnneeX"), 0), inum(l.get("MoisX"), 0)
        if y >= 2000 and 1 <= mth <= 12:
            return (y, mth)
        d = line_date(l)
        if d:
            return (int(d[:4]), int(d[5:7]))
        t = tst_by_id.get(clean(l.get("IDTextLST")))
        if t:
            y, mth = inum(t.get("AnneeX"), 0), inum(t.get("MoisX"), 0)
            if y >= 2000 and 1 <= mth <= 12:
                return (y, mth)
        return None

    def line_poste(l):
        """(مرجع ملف الاقتطاع، تاريخ المعالجة) لسطر RETOUR — pFich/pDate
        ثم اسم الملف وتاريخه من الدفعة الأم TextLST عند نقصهما."""
        t = tst_by_id.get(clean(l.get("IDTextLST")))
        poste = clean(l.get("pFich")) or (clean(t.get("FichierLibelle")) if t else "") or None
        return poste, line_date(l)

    n_retour_pay = 0

    def insert_retour_payments(item_id, cust_id, slots, ref_note):
        """تسجيل دفعات الاقتطاع في جدول الدفعات — للأحداث المقتطعة فعلاً فقط.

        الأحداث المقبولة: سطر RETOUR مقتطع EtatX=1 (المال اقتُطع فعلاً من
        حساب الزبون، وله سجل ReglementLST مطابق غالباً)، أو دفعة
        ReglementLST بلا سطر نجاح. المحاولات الفاشلة (EtatX=0) لا تُنشئ
        أي دفعة — هي إشعار فشل لا مال (في النسخ السابقة سُجّلت كل محاولة
        دفعة فظهرت دفعات وهمية بآلاف الدجنات لزبائن لم يسدّدوا).
        الدفعة تُربط بالقسط والبند، بطريقة «تحويل»، تاريخ المعالجة من
        pDate أو الدفعة الأم TextLST، ورقم وصل فريد OLDx-R<IDTextLIG>
        للأسطر أو OLDx-G<IDReglement> للدفعات بلا سطر. تعيد عدد الدفعات المسجّلة."""
        nonlocal n_retour_pay
        made = 0
        for s in slots:
            l = s.get("line")
            if s.get("_inst_id") is None or s.get("status") != "deducted":
                continue
            g = s.get("reg")
            if l is not None:
                if inum(l.get("EtatX"), -1) != ETAT_PAID:
                    continue          # محاولة فاشلة — لا مال
                tl_id = clean(l.get("IDTextLIG")) or f"X{s['_inst_id']}"
                receipt = f"{cfg['receipt_prefix']}R{tl_id}"
                pay_note = (f"{cat_label} | اقتطاع CCP | دوسييه {ref_note} | "
                            f"شهر {s['m']:02d}/{s['y']}")
            elif g is not None:
                receipt = f"{cfg['receipt_prefix']}G{clean(g.get('IDReglement')) or s['_inst_id']}"
                pay_note = (f"{cat_label} | اقتطاع CCP (سجل دفعة بلا سطر) | "
                            f"دوسييه {ref_note} | شهر {s['m']:02d}/{s['y']}")
            else:
                continue              # قسط مقتطع بالعدادات بلا دليل مصرفي — لا وصل
            if cur.execute("SELECT 1 FROM payments WHERE store_id=? AND receipt_number=?",
                           (store_id, receipt)).fetchone():
                continue
            if l is not None:
                poste, pdate = line_poste(l)
            else:
                poste = clean(g.get("FichierTXT")) or None
                pdate = g["_date"] if g is not None else None
            pay_date = pdate or s["due"]
            cur.execute(
                build_insert("payments", PAYMENT_COLS,
                             {"deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, cust_id, item_id, s["_inst_id"],
                 round(s["amount"] or 0, 2), "transfer", pay_date, receipt,
                 pay_note.strip(" |"),
                 shared["mig_id"], f"{pay_date} 12:00:00", f"{pay_date} 12:00:00"))
            made += 1
        n_retour_pay += made
        return made

    # ---- أسماء الأجهزة (اختياري): دوسييه -> اسم/أسماء المقال
    art_name = {}
    for a in articles:
        aid = clean(a.get("IDArticles"))
        if aid:
            art_name[aid] = clean(a.get("Libelle"))
    dossier_articles = defaultdict(list)
    for la in ligne_achat:
        keys = {k.upper(): k for k in la.keys()}
        dos_key = keys.get("IDACHATSLST") or keys.get("IDACHATS")
        art_key = keys.get("IDARTICLES") or keys.get("IDARTICLE")
        if dos_key and art_key:
            dref = parse_dossier(clean(la[dos_key]))
            aid = clean(la[art_key])
            if dref and aid in art_name and art_name[aid] not in dossier_articles[dref]:
                dossier_articles[dref].append(art_name[aid])

    existing_ccp = shared["existing_ccp"]
    cust_meta = shared["cust_meta"]
    merge_notes = shared["merge_notes"]
    cust_by_id = {}          # IDClients القديم -> customer_id (خاصة بهذه الفئة)
    real_ccp_by_old_id = {}  # IDClients القديم -> CCP الحقيقي من ClientsLST (للمطابقة)

    # ================================================================
    # 1) الزبائن — ClientsLST (الهوية = CCP الحقيقي فقط، الاسم ليس معياراً)
    # ================================================================
    def ensure_meta(cust_id, ccp, key, name, jour):
        if cust_id not in cust_meta:
            cust_meta[cust_id] = {"ccp": ccp, "key": key, "name": name}
        m = cust_meta[cust_id]
        m.setdefault("jour_by_cat", {})[cfg["code"]] = \
            jour if 1 <= jour <= 31 else cfg["default_jour"]
        return m

    def insert_placeholder_customer(client_id, reason):
        """زبون شكلي لسجل مفقود — رقم CCP شكلي بمساحة الفئة فلا يختلط عبر الفئات."""
        digits = f"8{cfg['ph_digit']}{int(client_id or 0) % 100000000:08d}"
        while digits in existing_ccp:
            digits = str(int(digits) + 1)[:10]
        cur.execute(
            build_insert("customers", CUSTOMER_COLS,
                         {"phone": "NULL", "address": "NULL", "is_active": "1",
                          "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
            (new_uuid(), store_id, "-", f"زبون قديم #{client_id}",
             digits, "00", digits.lstrip("0") or "0", reason, ts, ts))
        cust_id = cur.lastrowid
        existing_ccp[digits] = cust_id
        ensure_meta(cust_id, digits, "00", f"زبون قديم #{client_id}", cfg["default_jour"])
        return cust_id

    for c in sorted(clients, key=lambda r: inum(r.get("IDClients"))):
        cid = str(inum(c.get("IDClients")))
        if cid in cust_by_id:
            continue
        last = clean(c.get("NomCliFR"))
        first = clean(c.get("PrenCliFR"))
        full = clean(c.get("NomPrenomFR")) or f"{last} {first}".strip()
        if not last and not first:
            nm = strip_m_prefix(full)
            parts = nm.split(" ", 1)
            last = parts[0]
            first = parts[1] if len(parts) > 1 else ""
        if not (last or first):
            issue_cat("زبون بلا اسم", cid, "", "وُضع 'زبون قديم' — يلزم تصحيحه يدوياً")
            last, first = f"زبون قديم {cid}", ""

        digits = ccp_digits(c.get("CCPClient"))
        real_ccp_by_old_id[cid] = norm_ccp(digits)
        if not digits:
            # زبون بلا CCP: رقم شكلي فريد بمساحة الفئة حتى لا ينكسر التفرد أو يختلط
            digits = f"9{cfg['ph_digit']}{int(cid) % 100000000:08d}"
            while digits in existing_ccp:
                digits = str(int(digits) + 1)[:10]
            issue_cat("زبون بلا CCP", cid, full,
                      f"أُسند له رقم شكلي {digits} (مساحة فئة {cfg['code']})")
        ccp = norm_ccp(digits)

        state_code = inum(c.get("CodeFamEtatCli"), -1)
        jour = inum(c.get("JrePrelev"))
        old_rest = num(c.get("TotalReste"))
        old_solde = num(c.get("TotalSolde"))

        notes_lines = [
            f"[فئة {cfg['code']}] حالة الزبون في النظام القديم: "
            + (ETAT_TXT.get(state_code, f"كود {state_code}") if state_code >= 0
               else "غير معروفة"),
            f"[فئة {cfg['code']}] أرصدة النظام القديم: متبقي={old_rest:g} رصيد={old_solde:g}",
        ]
        if clean(c.get("NomCliAR")) or clean(c.get("PrenCliAR")):
            notes_lines.append(f"[فئة {cfg['code']}] الاسم بالعربية: "
                               + clean(c.get("NomCliAR")) + " " + clean(c.get("PrenCliAR")))
        if clean(c.get("Mail")):
            notes_lines.append(f"[فئة {cfg['code']}] بريد: {clean(c.get('Mail'))}")
        if clean(c.get("CNINum")):
            cin_d = parse_date(c.get("CNIDate")) or ""
            notes_lines.append(f"[فئة {cfg['code']}] بطاقة تعريف: {clean(c.get('CNINum'))}"
                               + (f" — {clean(c.get('CNILieu'))}" if clean(c.get("CNILieu")) else "")
                               + (f" — {cin_d}" if cin_d else ""))

        if ccp in existing_ccp:
            # نفس CCP = نفس الشخص — الهوية هي الحساب لا الاسم: عقود الفئتين
            # تتجمع تحت سجل زبون واحد باحد الأسماء المسجلة عليه، وكل عقد
            # يحتفظ بفئته عبر category_id فلا يحدث اختلاط. الأسماء الأخرى
            # لنفس الحساب تُحفظ كلها في ملاحظات الزبون بدل إنشاء سجلات جديدة.
            tgt = existing_ccp[ccp]
            cust_by_id[cid] = tgt
            if tgt not in cust_meta:
                r = cur.execute("SELECT ccp, ccp_key, last_name, first_name"
                                " FROM customers WHERE id=?", (tgt,)).fetchone()
                ensure_meta(tgt, r[0], r[1] or "00",
                            f"{r[2] or ''} {r[3] or ''}".strip().upper() or "زبون", jour)
            merge_notes.setdefault(tgt, []).extend(notes_lines)
            tgt_name = (cust_meta.get(tgt) or {}).get("name") or ""
            nm_u = full.strip().upper()
            if nm_u and nm_u != tgt_name.strip().upper():
                shared["alt_names"].setdefault(tgt, set()).add(full.strip())
            issue_cat("CCP مكرر — دُمج", cid, full,
                      "نفس CCP بين سجلين (فئة أخرى أو سابق) — دُمج بالحساب بغضّ النظر عن الاسم؛ "
                      "السجل الواحد يبقى باحد الأسماء والباقي في الملاحظات")
            continue

        key = ccp_digits(c.get("CCPCle")).zfill(2) or "00"
        created = parse_date(c.get("CreerLe")) or ts[:10]
        created_at = f"{created} 12:00:00"
        cur.execute(
            build_insert("customers", CUSTOMER_COLS,
                         {"is_active": "1", "deleted_at": "NULL",
                          "version": "1", "device_id": "NULL"}),
            (new_uuid(), store_id, first or "-", last, ccp, key,
             digits.lstrip("0") or "0",
             clean(c.get("Tel")) or None, clean(c.get("Adresse")) or None,
             " | ".join(notes_lines), created_at, created_at))
        cust_id = cur.lastrowid
        existing_ccp[ccp] = cust_id
        cust_by_id[cid] = cust_id
        ensure_meta(cust_id, ccp, key, f"{last} {first}".strip().upper(), jour)

    # ملاحظات الدمج — تُلحق بسجل الزبون الموحّد
    for tgt, lines in merge_notes.items():
        cur.execute("UPDATE customers SET notes=COALESCE(notes,'') || ' | ' || ?,"
                    " updated_at=?, version=version+1 WHERE id=?",
                    (" | ".join(lines), ts, tgt))
    merge_notes.clear()
    n_customers = len(cust_by_id)
    print(f"  زبائن متوفرون بعد الربط: {n_customers} (من {len(clients)} سجل)")

    # ================================================================
    # 2) تجميع أسطر RETOUR والدفعات حسب الدوسييه
    # ================================================================
    lines_by_doss = defaultdict(list)
    lines_invalid_ref = []   # مراجع دوسييهات جديدة بصيغة FP… (حروف+أرقام مثل
                             # FP260055) — لا تُسقط: تُنقل لاحقاً كعقود مستقلة
                             # لزبونها من pCCP مع أقساطها من أسطرها
    lines_bad_ref = []       # مراجع تالفّة يتعذّر استرجاعها (495//202، 10/02/20…) —
                             # لا تُهمَل: تُنقَذ لاحقاً عبر pCCP لصاحب الحساب
    for l in lignes:
        raw_p = clean(l.get("pDoss"))
        dref = parse_dossier(raw_p)
        if not dref:
            # فراغات غير قابلة للكسر داخل المرجع (مثل '2\xa0612/2025') تحجب
            # مرجعاً سليماً موجوداً في AchatsLST — تُجرَّب القراءة بعد إزالة الفراغات.
            dref = parse_dossier(re.sub(r"[\s\u00a0]+", "", raw_p))
        if not dref or dref[1] < 1990 or dref[1] > 2100 or dref[0] <= 0:
            l["_ym"] = line_ym(l)
            if re.match(r"^[A-Za-z]{1,4}\d{4,}$", raw_p.strip()):
                lines_invalid_ref.append(l)      # FP… — عقد مستقل من أسطره
            else:
                lines_bad_ref.append(l)          # مرجع تالف — إنقاذ عبر pCCP
            continue
        l["_ym"] = line_ym(l)
        lines_by_doss[dref].append(l)

    regs_by_doss = defaultdict(list)
    regs_no_doss = []
    for g in reglements:
        raw_g = clean(g.get("DossierAchat"))
        dref = parse_dossier(raw_g) or parse_dossier(re.sub(r"[\s\u00a0]+", "", raw_g))
        y, mth = inum(g.get("AnneeX"), 0), inum(g.get("MoisX"), 0)
        g["_ym"] = (y, mth) if (y >= 2000 and 1 <= mth <= 12) else None
        g["_date"] = parse_date(g.get("DateReg"))
        if dref and 1990 <= dref[1] <= 2100 and dref[0] > 0:
            regs_by_doss[dref].append(g)
        else:
            regs_no_doss.append(g)

    # عدد الزبائن المختلفين لكل مرجع دوسييه — نفس المرجع قد يتكرر لزبونين
    # مختلفين في البيانات القديمة، فيُنقل كل سجل كعقد مستقل (لا يُتخطى)
    dref_clients = defaultdict(set)
    for a in achats:
        d = parse_dossier(clean(a.get("DossierAchat")))
        if d:
            dref_clients[d].add(str(inum(a.get("IDClients"))))

    # ================================================================
    # 2-مكرر) تدقيق الدفعات: مجاميع أسطر TextLIG لكل دفعة (IDTextLST)
    #   مقابل مجاميع الدفعة الأم في TextLST — الدلالة المصحّحة من
    #   البيانات: Montant0=مجموع المقتطع (EtatX=1)، Montant1=مجموع
    #   المرفوض/الفاشل (EtatX=0)، Montant2=معارضة/أخرى، MontantGen=الإجمالي.
    #   تدقيق فقط: لا يوقف النقل ولا يغيّر أي قيمة، والتفصيل في
    #   تقرير convert_batches.csv.
    # ================================================================
    n_batch_ok = n_batch_diff = 0
    lines_by_tst = defaultdict(list)
    for l in lignes:
        lines_by_tst[clean(l.get("IDTextLST"))].append(l)
    for tid, ls in sorted(lines_by_tst.items(), key=lambda kv: inum(kv[0])):
        t = tst_by_id.get(tid)
        s_paid = s_fail = s_oth = 0.0
        n_paid = n_fail = n_oth = 0
        for l in ls:
            code = (l.get("EtatX") or "").strip()
            amt = num(l.get("pMnt"))
            if code == "1":
                s_paid += amt
                n_paid += 1
            elif code == "0":
                s_fail += amt
                n_fail += 1
            else:
                s_oth += amt
                n_oth += 1
        m0 = num(t.get("Montant0")) if t else 0.0
        m1 = num(t.get("Montant1")) if t else 0.0
        m2 = num(t.get("Montant2")) if t else 0.0
        gen = num(t.get("MontantGen")) if t else 0.0
        d_paid, d_fail = round(s_paid - m0, 2), round(s_fail - m1, 2)
        d_gen = round(s_paid + s_fail + s_oth - gen, 2)
        if abs(d_gen) <= 1:
            n_batch_ok += 1
        else:
            n_batch_diff += 1
        shared["batches"].append(
            (cat_label, tid,
             clean(t.get("FichierLibelle")) if t else "",
             parse_date(t.get("DateX")) if t else "",
             len(ls), n_paid, round(s_paid, 2), n_fail, round(s_fail, 2),
             n_oth, round(s_oth, 2), round(s_paid + s_fail + s_oth, 2),
             round(m0, 2), round(m1, 2), round(m2, 2), round(gen, 2),
             d_paid, d_fail, d_gen))
    print(f"  دفعات TextLST مُدقّقة: {len(lines_by_tst)} | مجاميع مطابقة: "
          f"{n_batch_ok} | بفروقات: {n_batch_diff}")

    # ================================================================
    # 3) العقود والبنود والأقساط — AchatsLST (بلا أي تخطي بسبب التعارض)
    # ================================================================
    def free_sequence(year, seq):
        """يرجع أول تسلسل غير مستخدم في هذه السنة: seq ثم +100000 ثم +200000...
        هكذا لا يُتخطى أي دوسييه بسبب تعارض المراجع بين الفئتين أو مع القاعدة."""
        attempt = seq
        for _ in range(1000):
            if not cur.execute(
                    "SELECT 1 FROM contracts WHERE store_id=? AND year=? AND sequence=?",
                    (store_id, year, attempt)).fetchone():
                return attempt
            attempt += SEQ_NS
        sys.exit(f"تعارض مراجع لا يُحل في السنة {year} (تسلسل يبدأ من {seq}) — "
                 "أعد التحويل بـ --replace لمسح بيانات الاستيراد القديمة")

    seen_doss = set()
    processed_drefs = set()
    n_contracts = n_items = n_install = n_cash_pay = 0
    status_counter = Counter()
    shifted_contracts = []
    attempts_total = counter_filled_total = 0

    for a in sorted(achats, key=lambda r: inum(r.get("IDAchatsLST"))):
        raw_doss = clean(a.get("DossierAchat"))
        dref = parse_dossier(raw_doss)
        inferred = False
        if not dref:
            # دوسييه بلا مرجع صالح: نستنتج مرجعاً من الرقم الداخلي وتاريخ البيع
            # كي لا يُفقد السجل — يُعلَّم في التقرير للمراجعة.
            seq_fb = inum(a.get("IDAchatsLST")) or 0
            year_fb = inum(a.get("AnneeX")) or (parse_date(a.get("DateAchats")) or f"{ts[:4]}-01-01")
            year_fb = int(str(year_fb)[:4]) if isinstance(year_fb, str) else year_fb
            year_fb = san_year(year_fb, int(ts[:4]))
            if seq_fb <= 0:
                issue_cat("دوسييه بمرجع غير صالح", clean(a.get("IDAchatsLST")), "",
                          f"DossierAchat='{raw_doss}' — لا يمكن استنتاج مرجع، تجاهل")
                continue
            dref = (seq_fb, year_fb)
            inferred = True
            issue_cat("مرجع دوسييه مُستنتج", seq_fb, f"{seq_fb}/{year_fb}",
                      f"DossierAchat='{raw_doss}' فارغ/غير صالح — استُنتج من IDAchatsLST والتاريخ")
            raw_doss = f"{dref[0]}/{dref[1]}"
        seq, year = dref
        client_id = str(inum(a.get("IDClients")))

        # نفس المرجع + نفس الزبون = تكرار إدخال — أُبقي الأول. أما نفس
        # المرجع لزبونين مختلفين فكل سجل عقد حقيقي مستقل يُنقل كاملاً،
        # والمطابقة لاحقاً للأسطر والدفعات تكون بالزبون (IDClients ثم
        # CCP) لا بالمرجع وحده.
        dkey = (dref, client_id)
        if dkey in seen_doss:
            issue_cat("دوسييه مكرر لنفس الزبون في المصدر", seq, f"{seq}/{year}",
                      f"IDAchatsLST={clean(a.get('IDAchatsLST'))} — أُبقي الأول وتجاهل هذا")
            continue
        seen_doss.add(dkey)

        # المساحة الداخلية لكل فئة: فئة 30 دائماً +100000 (لا تعارض مع فئة 10 أبداً)،
        # وفئة 10 تحتفظ بمرجعها، وإن اصطدم بمرجع موجود تُبحث له أول مساحة حرة.
        if cfg["seq_shift"]:
            eff_seq = seq + cfg["seq_shift"]
            if cur.execute("SELECT 1 FROM contracts WHERE store_id=? AND year=? AND sequence=?",
                           (store_id, year, eff_seq)).fetchone():
                eff_seq = free_sequence(year, eff_seq)
        else:
            eff_seq = free_sequence(year, seq)
        if eff_seq != seq:
            shifted_contracts.append((seq, year, eff_seq))

        cust_id = cust_by_id.get(client_id)
        if cust_id is None:
            cust_id = insert_placeholder_customer(
                client_id,
                f"أُنشئ آلياً أثناء الترحيل ({cat_label}): الدوسييه {seq}/{year} "
                "يشير لزبون غير موجود في ClientsLST")
            cust_by_id[client_id] = cust_id
            issue_cat("زبون مفقود أُنشئ شكلياً", client_id, "",
                      f"الدوسييه {seq}/{year} يشير إلى زبون غير موجود في ClientsLST")

        if cust_id not in cust_meta:
            r = cur.execute("SELECT ccp, ccp_key, last_name, first_name"
                            " FROM customers WHERE id=?", (cust_id,)).fetchone()
            ensure_meta(cust_id, r[0], r[1] or "00",
                        f"{r[2] or ''} {r[3] or ''}".strip().upper() or "زبون",
                        cfg["default_jour"])
        info = cust_meta[cust_id]
        date_achat = parse_date(a.get("DateAchats")) or ts[:10]
        created_at = f"{date_achat} 12:00:00"
        total_achat = num(a.get("TotalAchat"))
        old_rest = num(a.get("TotalReste"))
        remarque = clean(a.get("Remarque"))

        # توزيع أسطر RETOUR والدفعات على سجلات الدوسييه حسب الزبون:
        # دوسييه بزبون واحد يأخذ كل أسطره ودفعاته كما هي؛ أما ما يتكرر
        # مرجعه لزبونين مختلفين فتُوزَّع الأسطر بـ pCCP والدفعات بـ
        # IDAchats ثم IDClients ثم CCP حتى لا تذهب دفعة زبون لعقد زبون آخر.
        rec_ccp = real_ccp_by_old_id.get(client_id, "")
        if inferred and dref in dref_clients:
            # مرجع مُستنتج اصطدم بدوسييه حقيقي لزبون آخر — لا يأخذ شيئاً من مجمعه
            lines, regs = [], []
        else:
            multi_doss = len(dref_clients.get(dref, ())) > 1
            pool_l = lines_by_doss.get(dref, [])
            if multi_doss:
                lines = [l for l in pool_l
                         if norm_ccp(ccp_digits(l.get("pCCP"))) == rec_ccp]
                lines_by_doss[dref] = [l for l in pool_l
                                       if norm_ccp(ccp_digits(l.get("pCCP"))) != rec_ccp]
                regs = []
                keep_g = []
                for g in regs_by_doss.get(dref, []):
                    ida_g = clean(g.get("IDAchats"))
                    cid_g = str(inum(g.get("IDClients")))
                    ccp_g = norm_ccp(ccp_digits(g.get("CCPClient") or g.get("CCPCli")
                                                or g.get("CCP")))
                    if (ida_g and ida_g == clean(a.get("IDAchatsLST"))) \
                            or cid_g == client_id or (rec_ccp and ccp_g == rec_ccp):
                        regs.append(g)
                    else:
                        keep_g.append(g)
                regs_by_doss[dref] = keep_g
            else:
                lines = list(pool_l)
                lines_by_doss[dref] = []
                regs = list(regs_by_doss.get(dref, []))
                regs_by_doss[dref] = []
        lines.sort(key=lambda l: (l["_ym"] or (9999, 12),
                                  parse_date(l.get("pDate")) or "9999"))
        regs.sort(key=lambda g: (g["_date"] or "9999", inum(g.get("IDReglement"))))

        # --- أحداث الاقتطاع الفعلية (المال المستلم) من أسطر RETOUR والدفعات:
        #     EtatX=1 في سطر RETOUR = قسط اقتُطع فعلاً (وله سجل دفعة مطابق غالباً)
        #     EtatX=0 = محاولة لم تُقتطع (فشل بنك/رصيد) — تُكرر شهرياً حتى تُسدّد
        #     ولا تُنشئ قسطاً ولا دفعة؛ سجل دفعة (ReglementLST) بلا سطر نجاح
        #     = مال مستلم أيضاً (حدث اقتطاع)
        line_by_id = {}
        for l in lines:
            lid = clean(l.get("IDTextLIG"))
            if lid:
                line_by_id[lid] = l
        events = []
        ev_by_tl = {}
        for l in lines:
            if inum(l.get("EtatX"), -1) == ETAT_PAID:
                ev = {"line": l, "reg": None, "key": clean(l.get("IDTextLIG")),
                      "date": parse_date(l.get("pDate")),
                      "amount": num(l.get("pMnt")),
                      "poste": clean(l.get("pFich")) or None}
                events.append(ev)
                if ev["key"]:
                    ev_by_tl[ev["key"]] = ev
        for g in regs:
            tl = clean(g.get("IDTextLIG"))
            ev = ev_by_tl.get(tl) if tl else None
            if ev is not None:
                ev["reg"] = g
                if ev["date"] is None:
                    ev["date"] = g["_date"]
            else:
                events.append({"line": line_by_id.get(tl) if tl else None, "reg": g,
                               "key": f"R{clean(g.get('IDReglement'))}-{tl}",
                               "date": g["_date"], "amount": num(g.get("Montant")),
                               "poste": clean(g.get("FichierTXT")) or None})
        events.sort(key=lambda ev: (ev["date"] or "9999-99-99", ev["key"]))
        attempts_total += sum(1 for l in lines if inum(l.get("EtatX"), -1) != ETAT_PAID)

        # --- معطيات الخطة
        nb_ini = inum(a.get("NbEchINI"))
        mnt = num(a.get("MntPrelev"))
        ddebut = parse_date(a.get("DateDebut"))
        dfin_old = parse_date(a.get("DateFin"))
        jour = inum(a.get("JrePrelev")) or info["jour_by_cat"].get(cfg["code"], cfg["default_jour"])
        if not 1 <= jour <= 31:
            jour = cfg["default_jour"]
        nb_avn = inum(a.get("NBEchAVN"))
        nb_reg_ct = inum(a.get("NBEchREG"))
        if nb_reg_ct > 9000:      # قيمة فاسدة مثل 65534 في القاعدة القديمة
            nb_reg_ct = 0
        nb_rst_ct = inum(a.get("NbEchRST"))
        if nb_rst_ct > 9000:      # قيمة فاسدة — العداد الرسمي للأقساط المتبقية
            nb_rst_ct = 0

        art_names = dossier_articles.get(dref, [])
        product_name = (" + ".join(art_names)[:200] if art_names
                        else f"جهاز مبيع بالأقساط — دوسييه {seq}/{year}")

        plan_mode = None
        slots = []   # dict: sort,y,m,due,status,amount,line,reg,note

        if nb_ini > 0 and (mnt > 0 or lines or total_achat > 0):
            plan_mode = "plan"
            if mnt <= 0:
                amts = [num(l.get("pMnt")) for l in lines if num(l.get("pMnt")) > 0]
                mnt = Counter(amts).most_common(1)[0][0] if amts else (
                    round(total_achat / nb_ini, 2) if total_achat > 0 else 0)
            if ddebut is None:
                if lines and lines[0]["_ym"]:
                    y0, m0 = lines[0]["_ym"]
                    ddebut = due_str(y0, m0, jour)
                else:
                    ddebut = date_achat
            y0, m0 = int(ddebut[:4]), int(ddebut[5:7])
            if y0 != san_year(y0, year):
                issue_cat("سنة بداية مستحيلة", seq, f"{seq}/{year}",
                          f"DateDebut={ddebut} — اعتُمدت سنة الدوسييه {year} بنفس الشهور")
                y0 = san_year(y0, year)
            for k in range(nb_ini):
                y2, m2 = add_months_ym(y0, m0, k)
                slots.append({"sort": k + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": None,
                              "amount": None, "line": None, "reg": None, "note": ""})
            if dfin_old:
                span = (int(dfin_old[:4]) * 12 + int(dfin_old[5:7])) - (y0 * 12 + m0) + 1
                if span != nb_ini:
                    issue_cat("عدد الأقساط لا يطابق الفترة", seq, f"{seq}/{year}",
                              f"NbEchINI={nb_ini} بينما الفترة {ddebut}..{dfin_old} = {span} شهر — اعتُمد NbEchINI")
        elif mnt > 0 and total_achat >= mnt and inum(a.get("NbEchINI")) == 0:
            plan_mode = "plan"
            nb_ini = min(int(round(total_achat / mnt)), 120)
            if ddebut is None:
                ddebut = date_achat
            y0, m0 = int(ddebut[:4]), int(ddebut[5:7])
            if y0 != san_year(y0, year):
                issue_cat("سنة بداية مستحيلة", seq, f"{seq}/{year}",
                          f"DateDebut={ddebut} — اعتُمدت سنة الدوسييه {year} بنفس الشهور")
                y0 = san_year(y0, year)
            for k in range(nb_ini):
                y2, m2 = add_months_ym(y0, m0, k)
                slots.append({"sort": k + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": None,
                              "amount": None, "line": None, "reg": None, "note": ""})
        elif events:
            plan_mode = "lines"      # بلا خطة: أحداث الاقتطاع الفعلية هي الحقيقة
            mnt = num(a.get("MntPrelev"))
            if mnt <= 0:
                amts = [num(l.get("pMnt")) for l in lines if num(l.get("pMnt")) > 0]
                mnt = Counter(amts).most_common(1)[0][0] if amts else 0
            for i, ev in enumerate(events):
                l = ev["line"]
                if l is not None and l["_ym"]:
                    y2, m2 = l["_ym"]
                else:
                    d = ev["date"] or date_achat
                    y2, m2 = int(d[:4]), int(d[5:7])
                if y2 != san_year(y2, year):
                    issue_cat("سنة حدث اقتطاع مستحيلة", seq, f"{seq}/{year}",
                              f"شهر {(y2, m2)} — اعتُمدت سنة الدوسييه {year}")
                    y2 = san_year(y2, year)
                slots.append({"sort": i + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": "deducted",
                              "amount": ev["amount"] if ev["amount"] > 0 else (mnt or None),
                              "line": l, "reg": ev["reg"], "note": ""})
        else:
            plan_mode = "single"
            mnt = mnt if mnt > 0 else total_achat
            ys = san_year(int(date_achat[:4]), year)
            slots.append({"sort": 1, "y": ys, "m": int(date_achat[5:7]),
                          "due": due_str(ys, int(date_achat[5:7]), jour),
                          "status": None, "amount": None, "line": None, "reg": None,
                          "note": ""})
            if nb_ini > 1:
                issue_cat("دوسييه بعدد أقساط بلا خطة صالحة", seq, f"{seq}/{year}",
                          f"NbEchINI={nb_ini} بلا تواريخ/مبلغ — نُقل كدين واحد")

        ddebut_iso = slots[0]["due"] if slots else date_achat
        dfin = slots[-1]["due"] if slots else date_achat

        # --- المرجع الظاهر: فئة 10 كما هي، فئة 30 ببادئة مميزة.
        # المرجع الظاهر فريد إجبارياً في البرنامج (فهرس فريد على reference) —
        # إذا كان نفس مرجع الدوسييه مستعملاً لدوسييه زبون آخر تُضاف لاحقة
        # -2، -3… والمرجع الأصلي يُحفظ في ملاحظات العقد.
        base_ref = f"{cfg['ref_prefix']}{raw_doss}"
        visible_ref = base_ref
        n_sfx = 2
        while cur.execute("SELECT 1 FROM contract_items WHERE store_id=? AND reference=?",
                          (store_id, visible_ref)).fetchone():
            visible_ref = f"{base_ref}-{n_sfx}"
            n_sfx += 1

        # --- إدخال العقد والبند
        status_c = "completed" if old_rest <= 0 else "active"
        notes_c = remarque or None
        if eff_seq != seq:
            old_ref = raw_doss
            notes_c = ((remarque + " | ") if remarque else "") + \
                f"[{cat_label}] المرجع الأصلي: {old_ref} (المرجع الداخلي {eff_seq}/{year})"
        if visible_ref != base_ref:
            notes_c = ((notes_c + " | ") if notes_c else "") + \
                f"[{cat_label}] نفس مرجع الدوسييه مستعمل لدوسييه آخر — " \
                f"المرجع الظاهر لهذا العقد: {visible_ref}"
            issue_cat("مرجع دوسييه مُكرر لزبون آخر — مُيّز بلاحقة", seq, f"{seq}/{year}",
                      f"«{base_ref}» مستعمل — المرجع الظاهر لهذا العقد: {visible_ref}")
        cur.execute(
            build_insert("contracts",
                         ["store_id", "uuid", "customer_id", "year", "sequence",
                          "status", "notes", "created_at", "updated_at",
                          "deleted_at", "version", "device_id"],
                         {"deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
            (store_id, new_uuid(), cust_id, year, eff_seq, status_c,
             notes_c, created_at, created_at))
        contract_id = cur.lastrowid
        n_contracts += 1

        cur.execute(
            build_insert("contract_items",
                         ["uuid", "store_id", "contract_id", "product_id", "category_id",
                          "product_name_snapshot", "product_cost_price_snapshot",
                          "selling_price", "amount", "nbr_echeance", "jour_prel",
                          "ddebut", "dfin", "reference", "suffix", "status",
                          "created_at", "updated_at", "deleted_at", "version", "device_id"],
                         {"product_id": "NULL", "suffix": "1", "deleted_at": "NULL",
                          "version": "1", "device_id": "NULL"}),
            (new_uuid(), store_id, contract_id, shared["cat_ids"][cfg["code"]],
             product_name, None, round(total_achat, 2), round(mnt, 2),
             max(len(slots), 1), jour, ddebut_iso, dfin, visible_ref, status_c,
             created_at, created_at))
        item_id = cur.lastrowid
        n_items += 1
        processed_drefs.add(dref)
        if not cfg["seq_shift"] and eff_seq == seq:
            shared["years_seen"][year] = max(shared["years_seen"].get(year, 0), seq)

        # --- إسناد حالات الأقساط: الاقتطاع الفعلي بالترتيب (FIFO) + عدادات القديم
        #     عدد الأقساط المقتطعة = الأكبر بين (NbEchINI - NbEchRST) وأدلة EtatX=1
        #     وNBEchREG+NBEchAVN، مقيّداً بسقف المال المستلم فعلاً حسب محاسبة
        #     النظام القديم (TotalAchat - TotalReste) — كي لا يظهر دوسييه متمّماً
        #     ولا ديناً وهمياً حتى لو كانت عداداته أو أدلته متضاربة.
        if plan_mode == "plan":
            candidates = []
            if nb_ini > 0 and 0 <= nb_rst_ct <= len(slots):
                candidates.append(len(slots) - nb_rst_ct)     # العداد الرسمي للنظام القديم
            candidates.append(min(len(events), len(slots)))   # الدليل المصرفي (EtatX=1 + الدفعات)
            if nb_reg_ct + nb_avn > 0:
                candidates.append(min(nb_reg_ct + nb_avn, len(slots)))
            n_paid = max(candidates) if candidates else 0
            if old_rest <= 0:
                n_paid = len(slots)          # دوسييه مسدّد بالكامل حسب النظام القديم
            elif mnt > 0 and total_achat > 0:
                money_paid_old = total_achat - old_rest
                n_paid = min(n_paid, int(money_paid_old / mnt + 1e-7))
            n_paid = max(0, min(n_paid, len(slots)))
            counter_filled_total += max(0, n_paid - len(events))
            for k, s in enumerate(slots):
                if k < n_paid:
                    s["status"] = "deducted"
                    if k < len(events):
                        ev = events[k]
                        s["line"] = ev["line"]
                        s["reg"] = ev["reg"]
                        if (ev["amount"] or 0) > 0:
                            s["amount"] = ev["amount"]
            if len(events) > n_paid:
                excess_money = sum((ev["amount"] or 0) for ev in events[n_paid:])
                issue_cat("أدلة اقتطاع تتجاوز المبلغ المسجّل", seq, f"{seq}/{year}",
                          f"{len(events) - n_paid} حدث اقتطاع ({excess_money:g} دج) يتجاوز العدد "
                          f"المستنتج من عدادات القديم ومحاسبته ({n_paid}) — غالباً بيانات قديمة "
                          "غير متسقة؛ لم تُسجَّل كأقساط كي لا يظهر الدوسييه متمّماً خطأً")

        # --- الباقي: معلق (دين)، وفي وضع القسط الواحد المتبقي هو الحقيقة
        for s in slots:
            if s["status"] is None:
                s["status"] = "pending"
                s["amount"] = mnt
                if plan_mode == "single" and old_rest > 0:
                    s["amount"] = old_rest
                    s["note"] = "بيع بلا خطة أقساط — المتبقي كقسط واحد"
        if plan_mode == "single" and old_rest <= 0:
            for s in slots:
                if s["status"] == "pending":
                    s["status"] = "deducted"
                    s["amount"] = mnt
                    issue_cat("دوسييه مدفوع بلا أقساط مسجلة", seq, f"{seq}/{year}",
                              f"المتبقي القديم={old_rest:g} — اعتُبر مقتطعاً بالكامل")

        # --- متبقي بلا خطة (وضع الأحداث): قسط إضافي بالمتبقي
        if plan_mode == "lines" and old_rest > 0:
            paid_sum = sum(s["amount"] or 0 for s in slots
                           if s["status"] in ("deducted", "manual_paid"))
            rest_left = old_rest - paid_sum
            if rest_left > 1:
                last_y, last_m = slots[-1]["y"], slots[-1]["m"]
                y2, m2 = add_months_ym(last_y, last_m, 1)
                slots.append({"sort": len(slots) + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": "pending",
                              "amount": rest_left, "line": None, "reg": None,
                              "note": "متبقي بلا خطة"})
                issue_cat("متبقي بلا خطة أقساط", seq, f"{seq}/{year}",
                          f"أُضيف قسط واحد بمبلغ {rest_left:g}")

        # --- إدخال الأقساط
        for s in slots:
            poste = None
            processed_date = None
            if s["line"] is not None:
                poste, processed_date = line_poste(s["line"])
            elif s["reg"] is not None:
                poste = clean(s["reg"].get("FichierTXT")) or None
                processed_date = s["reg"]["_date"]
            cur.execute(
                build_insert("installments",
                             ["uuid", "store_id", "contract_item_id", "contract_id",
                              "customer_id", "customer_ccp_snapshot", "customer_ccp_key_snapshot",
                              "customer_name_snapshot", "amount", "reference", "jour_prel",
                              "sort_order", "due_date", "due_month", "due_year", "status",
                              "poste_reference", "processed_at", "processed_date",
                              "created_at", "updated_at", "deleted_at", "version", "device_id"],
                             {"processed_at": "NULL", "deleted_at": "NULL",
                              "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, item_id, contract_id, cust_id,
                 info["ccp"], info["key"], info["name"], round(s["amount"] or 0, 2),
                 visible_ref, jour, s["sort"], s["due"], s["m"], s["y"],
                 s["status"], poste, processed_date, created_at, created_at))
            s["_inst_id"] = cur.lastrowid
            n_install += 1
            status_counter[s["status"]] += 1
            mstat = monthly[(s["y"], s["m"])][s["status"]]
            mstat[0] += 1
            mstat[1] += s["amount"] or 0
            if s["status"] in OWED_STATUSES:
                owed_add(cust_id, s["amount"] or 0)

        # --- دفعات الاقتطاع (الأحداث المقتطعة فعلاً EtatX=1 أو دفعة بلا سطر نجاح)
        insert_retour_payments(item_id, cust_id, slots, visible_ref)

        # ملاحظة: كل سجلات ReglementLST لهذا الدوسييه استُهلكت ضمن أحداث الاقتطاع
        # أعلاه — لا تُسجَّل ثانية كدفعات نقدية (تفادي الحساب المزدوج). الدفعات
        # النقدية المستقلة تُنقل لاحقاً فقط لأدلة مال بلا دوسييه معالَج (القسم 4).

        # --- مطابقة المتبقي على مستوى الدوسييه
        owed = sum(s["amount"] or 0 for s in slots if s["status"] in OWED_STATUSES)
        if abs(owed - max(old_rest, 0)) > 1 and plan_mode != "single":
            issue_cat("فرق في متبقي الدوسييه", seq, f"{seq}/{year}",
                      f"القديم={max(old_rest, 0):g} المحسوب={owed:g}")

    # ================================================================
    # 3-مكرر) دوسييهات موجودة في TextLIG فقط (بلا سجل في AchatsLST):
    #   أسطر RETOUR بمرجع غير رقمي مثل FP260055، أو بمرجع دوسييه غير
    #   معالج إطلاقاً. زبونها يُنشأ من pCCP/pNom إن لم يوجد، وكل دوسييه
    #   يُنقل كعقد مستقل بوضع «الأسطر هي الحقيقة» وحالات أقساطه من
    #   EtatX — فلا يُسقط سطر RETOUR ولا يفقد زبون ما دام له CCP.
    # ================================================================
    def strip_honorific(name):
        """يزيل بادئات اللقب من أسماء أسطر RETOUR: M. / MME / MLLE / MR."""
        return re.sub(r"^(MME|MLLE|MR)\s+|^M\.\s*", "", (name or "").strip(),
                      flags=re.IGNORECASE).strip()

    def line_sort_key(l):
        return (l["_ym"] or (9999, 12), parse_date(l.get("pDate")) or "9999")

    orphan_lines = list(lines_invalid_ref)
    for dref_l, lines_d in list(lines_by_doss.items()):
        if lines_d and dref_l not in processed_drefs:
            orphan_lines.extend(lines_d)
            del lines_by_doss[dref_l]      # نُقلت — لا تُبلَّغ كأسطر ضائعة

    by_cust = defaultdict(lambda: defaultdict(list))
    for l in orphan_lines:
        ccp_l = norm_ccp(ccp_digits(l.get("pCCP")))
        if not ccp_l or ccp_l.strip("0") == "":
            # بلا CCP أو CCP صفري ('0') — لا هوية حقيقية ولا يمكن إنشاء زبون
            issue_cat("سطر RETOUR بلا CCP لدوسييه غير معالج — لم يُنقل",
                      clean(l.get("IDTextLIG")), strip_m_prefix(clean(l.get("pNom"))),
                      f"pDoss='{clean(l.get('pDoss'))}' ولا يوجد pCCP لإنشاء زبون أو ربط السطر")
            continue
        by_cust[ccp_l][clean(l.get("pDoss"))].append(l)

    tlig_next = {}          # آخر تسلسل مُسند في مساحة TextLIG لكل سنة
    n_orph_cust = n_orph_contr = 0

    def tlig_sequence(year_s):
        """أول تسلسل حرة في مساحة TextLIG (500001+) للسنة — لا تمس عدادات البرنامج."""
        s = tlig_next.get(year_s, TLIG_SEQ_BASE)
        while cur.execute("SELECT 1 FROM contracts WHERE store_id=? AND year=? AND sequence=?",
                          (store_id, year_s, s)).fetchone():
            s += 1
        tlig_next[year_s] = s + 1
        return s

    for ccp_l in sorted(by_cust):
        doss_map = by_cust[ccp_l]
        all_l = [l for ls in doss_map.values() for l in ls]
        first_line = min(all_l, key=line_sort_key)
        cust_id = existing_ccp.get(ccp_l)
        if cust_id is None:
            # زبون موجود في TextLIG فقط: يُنشأ من pCCP + pNom (الهوية = الحساب)
            nm = strip_honorific(clean(first_line.get("pNom"))) or f"زبون CCP {ccp_l}"
            parts = nm.split(" ", 1)
            last_n, first_n = parts[0], (parts[1] if len(parts) > 1 else "")
            d0 = line_date(first_line) or ts[:10]
            created_at_o = f"{d0} 12:00:00"
            cur.execute(
                build_insert("customers", CUSTOMER_COLS,
                             {"is_active": "1", "deleted_at": "NULL",
                              "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, first_n or "-", last_n, ccp_l, "00",
                 ccp_l.lstrip("0") or "0", None, None,
                 f"[{cat_label}] أُنشئ أثناء الترحيل من أسطر RETOUR (TextLIG) — "
                 "غير موجود في ClientsLST", created_at_o, created_at_o))
            cust_id = cur.lastrowid
            existing_ccp[ccp_l] = cust_id
            n_orph_cust += 1
            issue_cat("زبون أُنشئ من أسطر RETOUR", ccp_l, nm,
                      "CCP موجود في TextLIG فقط بلا سجل في ClientsLST — أُنشئ له سجل زبون "
                      "ونُقلت أسطره كعقد/عقود مستقلة")
        if cust_id not in cust_meta:
            r = cur.execute("SELECT ccp, ccp_key, last_name, first_name"
                            " FROM customers WHERE id=?", (cust_id,)).fetchone()
            ensure_meta(cust_id, r[0], r[1] or "00",
                        f"{r[2] or ''} {r[3] or ''}".strip().upper() or "زبون",
                        cfg["default_jour"])
        # أسماء مختلفة على نفس الحساب تُحفظ في ملاحظات الزبون (الهوية = CCP)
        names_seen = {strip_honorific(clean(l.get("pNom"))) for l in all_l}
        names_seen.discard("")
        reg_name = (cust_meta[cust_id].get("name") or "").strip().upper()
        for nm in names_seen:
            if nm and nm.upper() != reg_name:
                shared["alt_names"].setdefault(cust_id, set()).add(nm)
        info = cust_meta[cust_id]

        for raw_doss, ls in sorted(doss_map.items()):
            ls.sort(key=line_sort_key)
            dref_o = parse_dossier(raw_doss)
            # الأحداث المقتطعة فعلاً (EtatX=1) هي الأقساط المدفوعة — المحاولات
            # الفاشلة (EtatX=0) تُحصى فقط ولا تُنشئ أقساطاً ولا دفعات (فهي
            # تكرار شهري لنفس القسط المدين حتى يُسدّد — عدّها أقساطاً يضخّم
            # العقد عشرات الأضعاف كما حدث في النسخ السابقة).
            evs_o = [l for l in ls if inum(l.get("EtatX"), -1) == ETAT_PAID]
            attempts_o = len(ls) - len(evs_o)
            attempts_total += attempts_o
            if not evs_o:
                issue_cat("دوسييه TextLIG بلا اقتطاع فعلي — لم يُنقل", raw_doss or "؟",
                          strip_honorific(clean(ls[0].get("pNom"))),
                          f"{len(ls)} محاولة فاشلة (EtatX=0) بلا أي سطر مقتطع — لا مال ولا خطة "
                          "في المصدر؛ سُجّلت المحاولات في هذا التقرير فقط")
                if dref_o:
                    processed_drefs.add(dref_o)
                continue
            if dref_o and 1990 <= dref_o[1] <= 2100 and dref_o[0] > 0:
                # مرجع رقمي صالح لكن دوسييهه غير موجود في AchatsLST — نفس مساحة الفئة
                seq_o, year_o = dref_o
                year = year_o
                eff_seq = free_sequence(year, seq_o + cfg["seq_shift"])
                base_ref = f"{cfg['ref_prefix']}{seq_o}/{year_o}"
                ref_note = f"{seq_o}/{year_o}"
            else:
                # مرجع غير رقمي (FP…): تسلسل من مساحة TextLIG وسنة من أسطره
                years_o = [l["_ym"][0] for l in ls if l["_ym"]]
                year = san_year(min(years_o) if years_o else int(ts[:4]), int(ts[:4]))
                eff_seq = tlig_sequence(year)
                base_ref = f"{cfg['ref_prefix']}{raw_doss or f'TEXTLIG-{eff_seq}'}"
                ref_note = raw_doss or f"TEXTLIG-{eff_seq}"
            visible_ref = base_ref
            n_sfx = 2
            while cur.execute("SELECT 1 FROM contract_items WHERE store_id=? AND reference=?",
                              (store_id, visible_ref)).fetchone():
                visible_ref = f"{base_ref}-{n_sfx}"
                n_sfx += 1

            d0 = parse_date(ls[0].get("pDate"))
            jour = int(d0[8:10]) if d0 else cfg["default_jour"]
            if not 1 <= jour <= 31:
                jour = cfg["default_jour"]
            amts_o = [num(l.get("pMnt")) for l in ls if num(l.get("pMnt")) > 0]
            mnt_o = Counter(amts_o).most_common(1)[0][0] if amts_o else 0

            slots = []
            for i, l in enumerate(evs_o):
                if l["_ym"]:
                    y2, m2 = l["_ym"]
                else:
                    dd = line_date(l) or f"{year}-01-01"
                    y2, m2 = int(dd[:4]), int(dd[5:7])
                y2 = san_year(y2, year)
                slots.append({"sort": i + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": "deducted",
                              "amount": None, "line": l, "reg": None, "note": ""})
            for s in slots:
                amt_o = num(s["line"].get("pMnt"))
                s["amount"] = amt_o if amt_o > 0 else (mnt_o if mnt_o > 0 else 0)

            total_o = sum(s["amount"] or 0 for s in slots)
            # دوسييه جارٍ؟ آخر محاولة (مقتطعة أو فاشلة) في الشهر الحالي أو السابق —
            # العقد يُبقى نشطاً: المحاولات الفاشلة الحديثة تعني أن المدين لا يزال
            # يُطارد بالاقتطاع حتى لو لم ينجح أي اقتطاع بعد (مشكلة العقود
            # التي ظهرت «منتهية» خطأً لزبائن مثل DEKAR MOHAMED).
            last_ym_o = max((s["y"], s["m"]) for s in slots) if slots else None
            last_any = max((l["_ym"] for l in ls if l["_ym"]), default=None)
            if last_any is not None and (last_ym_o is None or last_any > last_ym_o):
                last_ym_o = last_any
            a_idx_o = ym_index(int(ts[:4]), int(ts[5:7]))
            ongoing_o = (last_ym_o is not None
                         and ym_index(*last_ym_o) >= a_idx_o - 1)
            status_c = "active" if ongoing_o else "completed"
            ddebut_iso = slots[0]["due"]
            dfin = slots[-1]["due"]
            created_at_o = f"{(parse_date(ls[0].get('pDate')) or ts[:10])} 12:00:00"
            notes_c = (f"[{cat_label}] دوسييه موجود في TextLIG فقط (بلا سجل في AchatsLST) — "
                       f"نُقل كعقد مستقل من {len(evs_o)} حدث اقتطاع فعلي "
                       f"(+{attempts_o} محاولة فاشلة مُحصاة في التقرير). المرجع الأصلي: "
                       f"{raw_doss or ref_note}")
            if ongoing_o:
                notes_c += (f" {ONGOING_TAG} آخر اقتطاع {last_ym_o[1]:02d}/{last_ym_o[0]} — "
                            "يُبقى العقد نشطاً لاستقبال أشهر الاقتطاع القادمة")

            cur.execute(
                build_insert("contracts",
                             ["store_id", "uuid", "customer_id", "year", "sequence",
                              "status", "notes", "created_at", "updated_at",
                              "deleted_at", "version", "device_id"],
                             {"deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                (store_id, new_uuid(), cust_id, year, eff_seq, status_c,
                 notes_c, created_at_o, created_at_o))
            contract_id = cur.lastrowid

            product_name = f"عقد من أسطر الاقتطاع (RETOUR) — دوسييه {ref_note}"
            cur.execute(
                build_insert("contract_items",
                             ["uuid", "store_id", "contract_id", "product_id", "category_id",
                              "product_name_snapshot", "product_cost_price_snapshot",
                              "selling_price", "amount", "nbr_echeance", "jour_prel",
                              "ddebut", "dfin", "reference", "suffix", "status",
                              "created_at", "updated_at", "deleted_at", "version", "device_id"],
                             {"product_id": "NULL", "suffix": "1", "deleted_at": "NULL",
                              "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, contract_id, shared["cat_ids"][cfg["code"]],
                 product_name, None, round(total_o, 2), round(mnt_o, 2),
                 max(len(slots), 1), jour, ddebut_iso, dfin, visible_ref, status_c,
                 created_at_o, created_at_o))
            item_id = cur.lastrowid

            for s in slots:
                poste, processed_date = line_poste(s["line"])
                cur.execute(
                    build_insert("installments",
                                 ["uuid", "store_id", "contract_item_id", "contract_id",
                                  "customer_id", "customer_ccp_snapshot", "customer_ccp_key_snapshot",
                                  "customer_name_snapshot", "amount", "reference", "jour_prel",
                                  "sort_order", "due_date", "due_month", "due_year", "status",
                                  "poste_reference", "processed_at", "processed_date",
                                  "created_at", "updated_at", "deleted_at", "version", "device_id"],
                                 {"processed_at": "NULL", "deleted_at": "NULL",
                                  "version": "1", "device_id": "NULL"}),
                    (new_uuid(), store_id, item_id, contract_id, cust_id,
                     info["ccp"], info["key"], info["name"], round(s["amount"] or 0, 2),
                     visible_ref, jour, s["sort"], s["due"], s["m"], s["y"],
                     s["status"], poste, processed_date, created_at_o, created_at_o))
                s["_inst_id"] = cur.lastrowid
                n_install += 1
                status_counter[s["status"]] += 1
                mstat = monthly[(s["y"], s["m"])][s["status"]]
                mstat[0] += 1
                mstat[1] += s["amount"] or 0
                if s["status"] in OWED_STATUSES:
                    owed_add(cust_id, s["amount"] or 0)

            # دفعات الاقتطاع الخاصة بعقود TextLIG — تظهر في سجل دفعات الزبون
            insert_retour_payments(item_id, cust_id, slots, visible_ref)

            if dref_o:
                processed_drefs.add(dref_o)
            n_orph_contr += 1
            issue_cat("دوسييه من TextLIG فقط — نُقل كعقد مستقل", eff_seq, ref_note,
                      f"الزبون {info['name']} ({ccp_l}) — {len(evs_o)} حدث اقتطاع فعلي "
                      f"(+{attempts_o} محاولة فاشلة) بمجموع {total_o:g} دج، المرجع الظاهر {visible_ref}"
                      + (f" — جارٍ (آخر محاولة {last_ym_o[1]:02d}/{last_ym_o[0]})" if ongoing_o else ""))

    # ================================================================
    # 4) دفعات لم تُلحق بأي عقد -> دفعات نقدية مستقلة لزبونها
    #    (بلا دوسييه، أو دوسييه غير معالج، أو دوسييه متعدد الزبائن لم
    #    يطابق فيها الزبون أياً من سجلاته). الهوية = CCP: تُربط بالزبون
    #    صاحب الحساب حتى لو كان الاسم المدوّن على الدفعة مختلفاً.
    # ================================================================
    orphan_regs = list(regs_no_doss)
    for regs_d in regs_by_doss.values():
        orphan_regs.extend(regs_d)   # المتبقي في المجاميع = ما لم يُلحق بعقد
    n_orphan_pay = 0
    for g in orphan_regs:
        cust_id = cust_by_id.get(str(inum(g.get("IDClients"))))
        via_ccp = False
        if cust_id is None:
            ccp_g = norm_ccp(ccp_digits(g.get("CCPClient") or g.get("CCPCli") or g.get("CCP")))
            cust_id = existing_ccp.get(ccp_g) if ccp_g else None
            via_ccp = cust_id is not None
        if cust_id is None:
            issue_cat("دفعة لزبون غير معروف — لم تُنقل", clean(g.get("IDReglement")),
                      strip_m_prefix(clean(g.get("NomCliFR"))),
                      f"الدوسييه '{clean(g.get('DossierAchat'))}' لم يُلحق بعقد (غير موجود أو لزبون آخر) "
                      "ولا يوجد CCP على الدفعة لربطها")
            continue
        if via_ccp:
            issue_cat("دفعة رُبطت بالحساب CCP", clean(g.get("IDReglement")),
                      strip_m_prefix(clean(g.get("NomCliFR"))),
                      "بلا مرجع زبون صالح — رُبطت بالزبون صاحب الحساب بغضّ النظر عن الاسم")
        receipt = clean(g.get("IDReglement"))
        if cur.execute("SELECT 1 FROM payments WHERE store_id=? AND receipt_number=?",
                       (store_id, f"{cfg['receipt_prefix']}{receipt}")).fetchone():
            issue_cat("رقم وصل دفعة مكرر — لم تُنقل", receipt,
                      strip_m_prefix(clean(g.get("NomCliFR"))),
                      f"الدوسييه '{clean(g.get('DossierAchat'))}'")
            continue
        amt = num(g.get("Montant"))
        date = g["_date"] or ts[:10]
        pay_note = (f"{cat_label} | دوسييه غير موجود أو غير مطابق '{clean(g.get('DossierAchat'))}' | "
                    + ("رُبطت بالحساب CCP | " if via_ccp else "")
                    + clean(g.get("NomCliFR"))).strip(" |")
        cur.execute(
            build_insert("payments", PAYMENT_COLS,
                         {"contract_item_id": "NULL", "installment_id": "NULL",
                          "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
            (new_uuid(), store_id, cust_id, round(amt, 2), args.reg_method, date,
             f"{cfg['receipt_prefix']}{receipt}", pay_note,
             shared["mig_id"], f"{date} 12:00:00", f"{date} 12:00:00"))
        n_orphan_pay += 1

    # ================================================================
    # 5) إنقاذ أسطر RETOUR يتيمة — النقل عبر pCCP (الهوية = الحساب)
    #    أسطر فشل ربطها بدوسييهها (مرجع تالف، دوسييه غير موجود في
    #    AchatsLST، أو دوسييه متعدد الزبائن لم يطابق فيها pCCP) لا
    #    تُهمَل بعد التسجيل في التقرير: المقتطع فعلاً (EtatX=1) تُنقل
    #    لصاحب الحساب pCCP — يُلحق بقسط عقد الزبون إذا عُرف العقد من
    #    (تسلسل المرجع + الزبون صاحب الحساب)، وإلا فالمبلغ يُسجَّل دفعة
    #    نقدية على الزبون بغضّ النظر عن الاسم المدوّن على السطر.
    #    المحاولات الفاشلة (EtatX=0) لا مال فيها — تُحصى في التقرير فقط
    #    ولا تُنشئ أي قسط أو دفعة.
    # ================================================================
    def line_ym(l):
        """شهر السطر: AnneeX/MoisX وإلا من pDate — وإلا None."""
        y, mth = inum(l.get("AnneeX"), 0), inum(l.get("MoisX"), 0)
        if y >= 2000 and 1 <= mth <= 12:
            return (y, mth)
        d = parse_date(l.get("pDate"))
        if d:
            return (int(d[:4]), int(d[5:7]))
        return None

    def insert_rescue_customer(l, ccp_l):
        """سجل زبون لحساب CCP حقيقي مقتطع منه مال ولم يوجد في ClientsLST.
        الهوية رقم الحساب نفسه، والاسم كما ورد على سطر RETOUR."""
        nm = strip_m_prefix(clean(l.get("pNom")))
        parts = nm.split(" ", 1)
        last = parts[0].strip() or f"حساب {ccp_l}"
        first = parts[1].strip() if len(parts) > 1 else ""
        note = ("[أُنشئ أثناء الترحيل] سطر RETOUR يتيمة مقتطع من حساب CCP غير مسجّل "
                "في ClientsLST — أُنشئ السجل بالحساب الحقيقي لنقل المبلغ")
        cur.execute(
            build_insert("customers", CUSTOMER_COLS,
                         {"phone": "NULL", "address": "NULL", "is_active": "1",
                          "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
            (new_uuid(), store_id, first or "-", last, ccp_l, "00",
             ccp_l.lstrip("0") or "0", note, ts, ts))
        new_id = cur.lastrowid
        existing_ccp[ccp_l] = new_id
        ensure_meta(new_id, ccp_l, "00", f"{last} {first}".strip().upper(),
                    cfg["default_jour"])
        issue_cat("حساب RETOUR غير مسجّل — أُنشئ له زبون", ccp_l, nm,
                  "سطر RETOUR يتيمة مقتطع من حساب غير موجود في ClientsLST — "
                  "أُنشئ السجل بالحساب الحقيقي؛ راجعه وادمجه إن كان لزبون معروف")
        return new_id

    n_orphan_lines = len(lines_bad_ref) + sum(len(v) for v in lines_by_doss.values())
    rescue = Counter()
    rescue_money = 0.0
    if n_orphan_lines:
        cat_id_r = shared["cat_ids"][cfg["code"]]
        orphan_lines = []
        for l in lines_bad_ref:
            l["_reason"] = f"مرجع الدوسييه تالف '{clean(l.get('pDoss'))}'"
            orphan_lines.append(l)
        for dref, lines_d in lines_by_doss.items():
            if dref not in processed_drefs:
                why = (f"الدوسييه {dref[0]}/{dref[1]} غير موجود في AchatsLST "
                       "(أو مكرر لنفس الزبون)")
            elif len(dref_clients.get(dref, ())) > 1:
                why = (f"الدوسييه {dref[0]}/{dref[1]} مشترك بين عدة زبائن "
                       "وpCCP لم يطابق أياً منهم")
            else:
                why = f"الدوسييه {dref[0]}/{dref[1]} لم يُلحق بعقد"
            for l in lines_d:
                l["_reason"] = why
                orphan_lines.append(l)
        lines_by_doss.clear()
        lines_bad_ref.clear()

        for ridx, l in enumerate(orphan_lines):
            ident = clean(l.get("IDTextLIG"))
            nm_l = strip_m_prefix(clean(l.get("pNom")))
            raw_doss_l = clean(l.get("pDoss"))
            ccp_l = norm_ccp(ccp_digits(l.get("pCCP")))
            etat = inum(l.get("EtatX"), -1)
            amt = num(l.get("pMnt"))
            reason = l["_reason"]
            poste = clean(l.get("pFich")) or None
            pdate = parse_date(l.get("pDate"))
            ym = l.get("_ym") or line_ym(l)
            if ym and not (1990 <= ym[0] <= 2100):
                ym = None
            etat_txt = ETAT_TXT.get(etat, f"كود {etat}")
            status = "deducted"    # تُنقل فقط الأحداث المقتطعة فعلاً (EtatX=1) — لها مال حقيقي

            if etat != ETAT_PAID:
                # محاولة لم تُقتطع (EtatX=0 أو كود آخر): لا مال — لا قسط ولا دفعة وهمية
                rescue[f"محاولة فاشلة ({etat_txt}) — لا مال"] += 1
                issue_cat("سطر RETOUR يتيم محاولة فاشلة — لا مال، لم يُنقل",
                          ident or ccp_l or "؟", nm_l,
                          f"{reason} | pCCP='{clean(l.get('pCCP'))}' | الحالة {etat_txt}")
                continue

            cust_id = existing_ccp.get(ccp_l) if ccp_l else None
            if cust_id is None and ccp_l and amt > 0:
                # المال مقتطع فعلاً وحسابه غير موجود في ClientsLST:
                # يُنشأ سجل زبون بالحساب الحقيقي حتى لا يُفقد المبلغ
                cust_id = insert_rescue_customer(l, ccp_l)
            if cust_id is None:
                rescue["بحساب غير معروف — لم يُنقل"] += 1
                issue_cat("سطر RETOUR يتيم مقتطع بحساب غير معروف — لم يُنقل",
                          ident or ccp_l or "؟", nm_l,
                          f"{reason} | pCCP='{clean(l.get('pCCP'))}' لا يطابق أي زبون")
                continue
            if cust_id not in cust_meta:
                r = cur.execute("SELECT ccp, ccp_key, last_name, first_name"
                                " FROM customers WHERE id=?", (cust_id,)).fetchone()
                ensure_meta(cust_id, r[0], r[1] or "00",
                            f"{r[2] or ''} {r[3] or ''}".strip().upper() or "زبون",
                            cfg["default_jour"])
            info = cust_meta[cust_id]

            # عقد الزبون بنفس تسلسل مرجع السطر — المطابقة بالحساب + التسلسل
            attach = None
            seq_m = re.match(r"^\s*(\d+)", raw_doss_l)
            if seq_m:
                rows_c = cur.execute(
                    """SELECT ci.id, ci.jour_prel, ci.amount, ci.reference,
                              ci.ddebut, ci.dfin, c.id, c.year
                       FROM contracts c JOIN contract_items ci ON ci.contract_id = c.id
                       WHERE c.store_id=? AND c.customer_id=? AND c.sequence=?
                         AND ci.category_id=?
                         AND c.deleted_at IS NULL AND ci.deleted_at IS NULL""",
                    (store_id, cust_id, int(seq_m.group(1)), cat_id_r)).fetchall()
                cands = list(rows_c)
                if len(cands) > 1 and ym:
                    idx_l = ym_index(*ym)
                    span = [r for r in cands
                            if r[4] and r[5]
                            and ym_index(int(str(r[4])[:4]), int(str(r[4])[5:7])) <= idx_l
                            <= ym_index(int(str(r[5])[:4]), int(str(r[5])[5:7]))]
                    if span:
                        cands = span
                if len(cands) == 1:
                    attach = cands[0]

            if attach is None or ym is None:
                if amt > 0:
                    # بلا عقد مطابق: المبلغ المقتطع يُودع دفعة نقدية على صاحب الحساب
                    receipt = f"RT{cfg['code']}-{ident or f'N{ridx}'}"
                    if cur.execute("SELECT 1 FROM payments WHERE store_id=?"
                                   " AND receipt_number=?", (store_id, receipt)).fetchone():
                        rescue["وصل مكرر — لم يُنقل"] += 1
                        issue_cat("سطر RETOUR يتيم — وصل مكرر لم يُنقل", receipt, nm_l, reason)
                        continue
                    pay_date = pdate or (due_str(ym[0], ym[1], cfg["default_jour"])
                                         if ym else ts[:10])
                    pay_note = (f"{cat_label} | سطر RETOUR يتيمة نُقلت بالحساب CCP {ccp_l} | "
                                f"{reason} | {clean(l.get('pFich'))} | {nm_l}").strip(" |")
                    cur.execute(
                        build_insert("payments", PAYMENT_COLS,
                                     {"contract_item_id": "NULL", "installment_id": "NULL",
                                      "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                        (new_uuid(), store_id, cust_id, round(amt, 2), args.reg_method,
                         pay_date, receipt, pay_note, shared["mig_id"],
                         f"{pay_date} 12:00:00", f"{pay_date} 12:00:00"))
                    rescue["دفعة نقدية عبر CCP"] += 1
                    rescue_money += amt
                    issue_cat("سطر RETOUR يتيم — أُودع مبلغه دفعة نقدية عبر CCP",
                              ident or receipt, nm_l,
                              f"{reason} | pCCP={ccp_l} | شهر {fmt_ym(*ym) if ym else '؟'} "
                              f"مبلغ {amt:g} — لا عقد لزبون الحساب بنفس تسلسل المرجع")
                else:
                    rescue["مقتطع بلا مبلغ — لم يُنقل"] += 1
                    issue_cat("سطر RETOUR يتيم مقتطع بلا مبلغ — لم يُنقل", ident, nm_l,
                              f"{reason} | pMnt='{clean(l.get('pMnt'))}'")
                continue

            # --- ربط السطر بعقد الزبون: قسط الشهر موجود → يُحدَّث بدليل البنك
            item_id, jour_i, amount_i, ref_i, ddebut_i, dfin_i, contract_id, cyear = attach
            jour_i = jour_i if jour_i and 1 <= int(jour_i) <= 31 else cfg["default_jour"]
            row = cur.execute(
                "SELECT id, status, amount, due_year, due_month FROM installments"
                " WHERE contract_item_id=? AND deleted_at IS NULL"
                " AND due_year=? AND due_month=? ORDER BY sort_order LIMIT 1",
                (item_id, ym[0], ym[1])).fetchone()
            if row:
                rid, rstatus, ramount, ry, rm = row
                if rstatus in ("deducted", "manual_paid", "split"):
                    # المال مسجّل مسبقاً على هذا القسط — تجنب الحساب المزدوج
                    rescue["مكرر — القسط مسجّل مسبقاً"] += 1
                    issue_cat("سطر RETOUR يتيم مكرر — القسط مسجّل مسبقاً", ident, nm_l,
                              f"{reason} | شهر {fmt_ym(*ym)} مبلغ {amt:g} — حالته الحالية "
                              f"{STATUS_AR.get(rstatus, rstatus)} ولم تُمَس")
                else:
                    new_amt = amt if amt > 0 else ramount
                    cur.execute(
                        "UPDATE installments SET status=?, amount=?, poste_reference=?,"
                        " processed_date=?, updated_at=?, version=version+1 WHERE id=?",
                        (status, round(new_amt, 2), poste, pdate, ts, rid))
                    mstat_o = monthly[(ry, rm)][rstatus]
                    mstat_o[0] -= 1
                    mstat_o[1] -= ramount or 0
                    mstat_n = monthly[(ym[0], ym[1])][status]
                    mstat_n[0] += 1
                    mstat_n[1] += new_amt
                    if rstatus in OWED_STATUSES:
                        owed_add(cust_id, -(ramount or 0))
                    if status in OWED_STATUSES:
                        owed_add(cust_id, new_amt)
                    rescue["رُبط بقسط عقد الزبون"] += 1
                    if status == "deducted":
                        # دفعة الاقتطاع تُسجَّل في جدول الدفعات أيضاً (سجل دفعات
                        # الزبون) كما يحدث لعقود AchatsLST والعقود المستقلة.
                        insert_retour_payments(item_id, cust_id, [{
                            "line": l, "_inst_id": rid, "status": status,
                            "amount": new_amt, "m": ym[1], "y": ym[0],
                            "due": due_str(ym[0], ym[1], jour_i)}], ref_i)
                    issue_cat("سطر RETOUR يتيم رُبط بقسط عقد الزبون عبر CCP", ident, nm_l,
                              f"{reason} | pCCP={ccp_l} | شهر {fmt_ym(*ym)} مبلغ {new_amt:g} "
                              f"— الحالة {etat_txt} (كانت {STATUS_AR.get(rstatus, rstatus)})")
            else:
                # شهر خارج خطة العقد: قسط إضافي يحمل دليل البنك كما هو
                sort_i = (cur.execute(
                    "SELECT COALESCE(MAX(sort_order),0) FROM installments"
                    " WHERE contract_item_id=?", (item_id,)).fetchone()[0]) + 1
                due_i = due_str(ym[0], ym[1], jour_i)
                ins_amt = amt if amt > 0 else amount_i
                cur.execute(
                    build_insert("installments",
                                 ["uuid", "store_id", "contract_item_id", "contract_id",
                                  "customer_id", "customer_ccp_snapshot",
                                  "customer_ccp_key_snapshot", "customer_name_snapshot",
                                  "amount", "reference", "jour_prel", "sort_order",
                                  "due_date", "due_month", "due_year", "status",
                                  "poste_reference", "processed_at", "processed_date",
                                  "created_at", "updated_at", "deleted_at", "version",
                                  "device_id"],
                                 {"processed_at": "NULL", "deleted_at": "NULL",
                                  "version": "1", "device_id": "NULL"}),
                    (new_uuid(), store_id, item_id, contract_id, cust_id,
                     info["ccp"], info["key"], info["name"], round(ins_amt, 2),
                     ref_i, jour_i, sort_i, due_i, ym[1], ym[0],
                     status, poste, pdate, ts, ts))
                extra_inst_id = cur.lastrowid
                mstat_n = monthly[(ym[0], ym[1])][status]
                mstat_n[0] += 1
                mstat_n[1] += ins_amt
                if status in OWED_STATUSES:
                    owed_add(cust_id, ins_amt)
                rescue["قسط إضافي لعقد الزبون"] += 1
                if status == "deducted":
                    # دفعة الاقتطاع للقسط الإضافي تُسجَّل في جدول الدفعات أيضاً.
                    insert_retour_payments(item_id, cust_id, [{
                        "line": l, "_inst_id": extra_inst_id, "status": status,
                        "amount": ins_amt, "m": ym[1], "y": ym[0],
                        "due": due_i}], ref_i)
                issue_cat("سطر RETOUR يتيم — أُضيف قسطاً لعقد الزبون عبر CCP", ident, nm_l,
                          f"{reason} | pCCP={ccp_l} | شهر {fmt_ym(*ym)} مبلغ {ins_amt:g} "
                          f"— الحالة {etat_txt}")

    if n_orphan_lines:
        print(f"  إنقاذ أسطر RETOUR يتيمة عبر CCP: {n_orphan_lines} سطر — "
              + " | ".join(f"{k}={v}" for k, v in sorted(rescue.items()))
              + (f" | مبلغ الأدعة النقدية: {rescue_money:g} دج" if rescue_money else ""))

    # ================================================================
    # 6) مطابقة المتبقيات على مستوى الزبون — مجمّعة لكل سجل زبون موحّد:
    #    الزبون الذي يجمع عدة سجلات قديمة بنفس CCP (دُمج) يُقارَن مرة واحدة
    #    مقابل مجموع متبقيات كل سجلاته في هذه الفئة — لا لكل سجل على حدة
    #    (مقارنة كل سجل وحده تُظهر فروقاً وهمية ضخمة لزبائن مدمجين).
    #    المديونية المحسوبة هنا خاصة بهذه الفئة فقط (الفئة الأخرى لها
    #    تقريرها الخاص بمديونيتها هي).
    # ================================================================
    n_bal = 0
    rest_by_cust = defaultdict(float)
    ids_by_cust = defaultdict(list)
    name_by_cust = {}
    for c in clients:
        cid = str(inum(c.get("IDClients")))
        cust_id = cust_by_id.get(cid)
        if cust_id is None:
            continue
        rest_by_cust[cust_id] += num(c.get("TotalReste"))
        ids_by_cust[cust_id].append(cid)
        name_by_cust.setdefault(
            cust_id,
            f"{clean(c.get('NomCliFR'))} {clean(c.get('PrenCliFR'))}".strip())
    cat_owed = shared["owed_by_cat"].get(cat_label, {})
    for cust_id, old_rest_sum in sorted(rest_by_cust.items()):
        computed = cat_owed.get(cust_id, 0.0)
        if abs(computed - max(old_rest_sum, 0)) > 1:
            shared["all_balances"].append(
                (cat_label, name_by_cust.get(cust_id, ""),
                 "، ".join(ids_by_cust[cust_id]), max(old_rest_sum, 0),
                 round(computed, 2),
                 round(computed - max(old_rest_sum, 0), 2)))
            n_bal += 1

    print(f"  عقود={n_contracts} بنود={n_items} أقساط={n_install}")
    if n_orph_contr:
        print(f"  دوسييهات TextLIG فقط نُقلت كعقود مستقلة: {n_orph_contr} "
              f"(زبائن أُنشئوا من pCCP/pNom: {n_orph_cust})")
    if status_counter:
        print("  حالات الأقساط: " + " | ".join(f"{STATUS_AR[k]}={v}"
                                               for k, v in sorted(status_counter.items())))
    print(f"  محاولات اقتطاع فاشلة EtatX=0 (تقرير فقط — بلا أقساط ولا دفعات): {attempts_total}"
          f" | أقساط مقتطعة بالعدادات بلا دليل مصرفي: {counter_filled_total}")
    if shifted_contracts:
        print(f"  مراجع أُزاحت داخلياً لتجنب التعارض: {len(shifted_contracts)} "
              f"(المرجع الأصلي محفوظ في المرجع الظاهر وملاحظات العقد)")
    if n_orphan_pay:
        print(f"  دفعات نقدية مستقلة (دوسييه غير معالج): {n_orphan_pay}")
    if n_retour_pay:
        print(f"  دفعات الاقتطاع المسجّلة من أسطر RETOUR (تظهر في سجل دفعات الزبون): {n_retour_pay}")
    print(f"  ملاحظات: {sum(1 for r in all_issues if r[0] == cat_label)}"
          f" | فروقات متبقيات: {n_bal}")
    return {"customers": n_customers, "contracts": n_contracts,
            "items": n_items, "installments": n_install,
            "payments_cash": n_cash_pay + n_orphan_pay,
            "payments_retour": n_retour_pay,
            "contracts_textlig": n_orph_contr, "customers_textlig": n_orph_cust,
            "attempts": attempts_total, "counter_filled": counter_filled_total,
            "rescued_lines": n_orphan_lines,
            "rescue_detail": dict(rescue),
            "statuses": dict(status_counter)}


# ================================================================
# البرنامج الرئيسي
# ================================================================
def main():
    ap = argparse.ArgumentParser(
        description="تحويل بيانات NewF10 + NewF30 (HFSQL/WINDEV) إلى YasFacilite في عملية واحدة منظمة")
    ap.add_argument("--db", required=True, help="مسار قاعدة SQLite للنظام الجديد")
    ap.add_argument("--src", default=DEFAULT_SRC,
                    help=f"مجلد المصدر الذي يحوي NewF10-xml و NewF30-xml (افتراضي: {DEFAULT_SRC})")
    ap.add_argument("--cat10", default="فئة 10", help="اسم فئة الاقتطاع 10 في البرنامج")
    ap.add_argument("--cat30", default="فئة 30", help="اسم فئة الاقتطاع 30 في البرنامج")
    ap.add_argument("--reg-method", choices=["cash", "other"], default="cash",
                    help="طريقة الدفع المسجلة للدفعات النقدية المستوردة (افتراضي: cash)")
    ap.add_argument("--store-id", type=int, default=None, help="معرف المحل (افتراضياً المحل الوحيد)")
    ap.add_argument("--dry-run", action="store_true", help="تجربة دون حفظ أي تغيير")
    ap.add_argument("--replace", action="store_true",
                    help="مسح بيانات النشاط للمحل (زبائن/عقود/أقساط/دفعات/عدادات) ثم إعادة "
                         "التحويل من الصفر — مطلوب إذا سبق استيراد القاعدة بالسكربتات القديمة")
    ap.add_argument("--yes", action="store_true", help="تأكيد تلقائي لـ --replace بلا سؤال")
    ap.add_argument("--fix-only", action="store_true",
                    help="بدون تحويل: فقط إصلاح الأقساط المعلقة وحالات العقود في قاعدة محوّلة سابقاً")
    ap.add_argument("--no-fix", action="store_true",
                    help="تعطيل خطوة إعادة جدولة الأقساط المعلقة وحالات العقود")
    ap.add_argument("--start", default=None,
                    help="شهر بدء الاقتطاع للإصلاح بصيغة YYYY-MM (افتراضياً الشهر الحالي)")
    ap.add_argument("--revive-rejected", action="store_true",
                    help="إعادة الأقساط المرفوضة بلا دفعة إلى 'معلق' لتدخل دورية الاقتطاع "
                         "(لا يشمل المعارضة ولا الحساب المغلق)")
    ap.add_argument("--no-30-shift", action="store_true",
                    help="عدم إزاحة مراجع فئة 30 الداخلية (غير مستحسن — التعارض يُحل بالإزاحة)")
    ap.add_argument("--reports-dir", default=None,
                    help="مجلد التقارير (افتراضياً مجلد المصدر)")
    ap.add_argument("--report", default="convert_report.csv", help="تقرير الملاحظات")
    ap.add_argument("--balances", default="convert_balances.csv", help="تقرير المتبقيات")
    ap.add_argument("--monthly", default="convert_monthly.csv", help="تقرير الحالة الشهرية")
    ap.add_argument("--fix-report", default="convert_fix.csv",
                    help="تقرير إصلاح الأقساط المعلقة سطراً بسطر")
    ap.add_argument("--batches", default="convert_batches.csv",
                    help="تقرير مطابقة مجاميع دفعات TextLST مع أسطر TextLIG")
    args = ap.parse_args()

    if not Path(args.db).exists():
        sys.exit(f"قاعدة البيانات غير موجودة: {args.db}")

    if args.fix_only:
        if args.replace:
            sys.exit("--fix-only و --replace لا يستعملان معاً.")
        return fix_only_main(args)

    src = Path(args.src)
    cfgs = []
    for base in CATEGORY_DEFS:
        cfg = dict(base)
        cfg["name"] = args.cat10 if base["code"] == "10" else args.cat30
        if args.no_30_shift and base["code"] == "30":
            cfg["seq_shift"] = 0
            cfg["ref_prefix"] = ""
        folder = src / cfg["folder"]
        if not folder.exists():
            sys.exit(f"مجلد الفئة غير موجود: {folder}\n"
                     "ضع مجلدَي NewF10-xml و NewF30-xml داخل مجلد المصدر (--src).")
        missing = [f for f in REQUIRED_FILES if not (folder / f).exists()]
        if missing:
            sys.exit(f"ملفات مفقودة في {folder} : " + ", ".join(missing))
        cfgs.append(cfg)

    reports_dir = Path(args.reports_dir) if args.reports_dir else src
    paths = {k: str(reports_dir / v) for k, v in
             (("report", args.report), ("balances", args.balances),
              ("monthly", args.monthly), ("fix", args.fix_report),
              ("batches", args.batches))}

    if not args.dry_run:
        bak = f"{args.db}.bak-{datetime.now():%Y%m%d-%H%M%S}"
        shutil.copy2(args.db, bak)
        print(f"نسخة احتياطية: {bak}")

    con = sqlite3.connect(args.db, isolation_level=None)
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    cur = con.cursor()
    ts = now_ts()

    # ---- المحل
    if args.store_id:
        row = cur.execute("SELECT id, name FROM stores WHERE id=?", (args.store_id,)).fetchone()
    else:
        row = cur.execute("SELECT id, name FROM stores ORDER BY id LIMIT 1").fetchone()
    if not row:
        sys.exit("لا يوجد محل في قاعدة البيانات — شغّل البرنامج الجديد أولاً حتى يُنشأ المحل.")
    store_id, store_name = row
    print(f"المحل: #{store_id} {store_name}")

    # ---- بيانات استيراد قديمة؟
    found_markers = [k for (k,) in cur.execute(
        f"SELECT key FROM app_settings WHERE key IN "
        f"({', '.join('?' for _ in OLD_MARKERS)})", OLD_MARKERS).fetchall()]
    existing_counts = {
        t: cur.execute(f"SELECT COUNT(*) FROM {t} WHERE store_id=?", (store_id,)).fetchone()[0]
        for t in ("customers", "contracts", "installments", "payments")}
    if existing_counts["contracts"] or existing_counts["customers"]:
        print(f"[تنبيه] المحل يحتوي بيانات قائمة: زبائن={existing_counts['customers']} "
              f"عقود={existing_counts['contracts']} أقساط={existing_counts['installments']} "
              f"دفعات={existing_counts['payments']}" +
              (f" | مفاتيح استيراد قديم: {', '.join(found_markers)}" if found_markers else ""))
        if not args.replace:
            sys.exit("لإعادة التحويل بشكل نظيف فوق هذه البيانات مرّر --replace "
                     "(تُنشأ نسخة احتياطية تلقائية قبل المسح).")
        if not args.yes:
            ans = input(f"سيُمسح كل ما ذُكر أعلاه للمحل #{store_id} ثم يُعاد التحويل. "
                        "أكّد بكتابة نعم: ").strip()
            if ans not in ("نعم", "n", "y", "yes"):
                sys.exit("أُلغيت العملية — لم يتغير شيء.")

    con.execute("BEGIN")
    try:
        wiped = None
        if args.replace:
            wiped = replace_business_data(cur, store_id)
            print("تم مسح بيانات النشاط للمحل: "
                  + " | ".join(f"{t}={n}" for t, n in wiped.items()))

        # ---- مستخدم الترحيل (معطل — لا يمكنه الدخول)
        row = cur.execute("SELECT id FROM users WHERE username=?", (MIG_USER,)).fetchone()
        if row:
            mig_id = row[0]
        else:
            cur.execute(
                build_insert("users",
                             ["uuid", "store_id", "username", "password_hash", "full_name",
                              "role", "is_active", "created_at", "updated_at", "version"],
                             {"role": "'cashier'", "is_active": "0", "version": "1"}),
                (new_uuid(), store_id, MIG_USER, "!disabled!",
                 "تحويل بيانات HFSQL (فئة 10 + فئة 30)", ts, ts))
            mig_id = cur.lastrowid

        # ---- فئات الاقتطاع: تُقرأ من القاعدة، وإن لم توجد تُنشئ آلياً مع تنبيه
        cat_ids = {}
        for cfg in cfgs:
            r = cur.execute("SELECT id, name, ccp_account, ccp_key FROM categories"
                            " WHERE store_id=? AND deleted_at IS NULL AND name=?",
                            (store_id, cfg["name"].strip())).fetchone()
            if not r:
                r = cur.execute("SELECT id, name, ccp_account, ccp_key FROM categories"
                                " WHERE store_id=? AND deleted_at IS NULL AND trim(name)=?",
                                (store_id, cfg["name"].strip())).fetchone()
            if not r:
                cur.execute(
                    build_insert("categories",
                                 ["uuid", "store_id", "name", "ccp_account", "ccp_key",
                                  "notes", "is_active", "created_at", "updated_at",
                                  "deleted_at", "version", "device_id"],
                                 {"is_active": "1", "deleted_at": "NULL",
                                  "version": "1", "device_id": "NULL"}),
                    (new_uuid(), store_id, cfg["name"].strip(), "0000000000", "00",
                     f"أُنشئت آلياً أثناء التحويل (مجلد {cfg['folder']}) — "
                     "أدخل رقم CCP الحقيقي للفئة من الإعدادات لتوجيه الاقتطاعات صحيحاً",
                     ts, ts))
                cat_id = cur.lastrowid
                print(f"[تنبيه] فئة '{cfg['name']}' غير موجودة — أُنشئت آلياً #{cat_id} "
                      "بحساب CCP شكلي، حدّث رقم الحساب من الإعدادات.")
            else:
                cat_id = r[0]
                print(f"فئة الاقتطاع '{r[1]}': #{cat_id} (حساب {r[2]}-{r[3]})")
            cat_ids[cfg["code"]] = cat_id

        # سجل الزبائن الحاليين: CCP -> customer_id — هذا هو معيار الهوية الوحيد
        # عند الإدخال (الاسم لا يُستعمل للمطابقة أبداً).
        shared = {
            "existing_ccp": {r[0]: r[1] for r in cur.execute(
                "SELECT ccp, id FROM customers WHERE store_id=? AND deleted_at IS NULL",
                (store_id,))},
            "cust_meta": {},
            "merge_notes": defaultdict(list),
            "alt_names": defaultdict(set),
            "all_issues": [],
            "all_balances": [],
            "batches": [],
            "monthly": defaultdict(lambda: defaultdict(
                lambda: defaultdict(lambda: [0, 0.0]))),
            "owed_by_cust": {},
            "owed_by_cat": defaultdict(dict),
            "years_seen": {},
            "cat_ids": cat_ids,
            "mig_id": mig_id,
        }

        # ---- التحويل: فئة 10 ثم فئة 30 داخل نفس المعاملة
        results = {}
        for cfg in cfgs:
            results[cfg["code"]] = import_category(cur, args, cfg, store_id, shared, ts)

        # ---- أسماء إضافية لنفس الحساب: الهوية CCP، والسجل يظهر باحد الأسماء
        # وبقية الأسماء المسجلة على نفس الحساب تُحفظ في الملاحظات.
        for tgt, names in shared["alt_names"].items():
            if names:
                cur.execute(
                    "UPDATE customers SET notes=COALESCE(notes,'') || ' | ' || ?,"
                    " updated_at=?, version=version+1 WHERE id=?",
                    ("[أسماء أخرى على نفس الحساب] " + " ، ".join(sorted(names)), ts, tgt))

        # ---- عدادات المراجع لكل سنة (من فئة 10 فقط — مساحة فئة 30 لا تعترض الطريق)
        for year, max_seq in sorted(shared["years_seen"].items()):
            nxt = max_seq + 1
            row = cur.execute("SELECT next_sequence FROM reference_sequences"
                              " WHERE store_id=? AND year=?", (store_id, year)).fetchone()
            if row:
                nxt = max(nxt, row[0])
                cur.execute("UPDATE reference_sequences SET next_sequence=?"
                            " WHERE store_id=? AND year=?", (nxt, store_id, year))
            else:
                cur.execute("INSERT INTO reference_sequences (store_id, year, next_sequence,"
                            " updated_at) VALUES (?,?,?,?)", (store_id, year, nxt, ts))
            for dev_id, in cur.execute(
                    "SELECT id FROM devices WHERE store_id=? AND is_active=1",
                    (store_id,)).fetchall():
                alloc = cur.execute(
                    "SELECT id, next_sequence FROM reference_allocations"
                    " WHERE store_id=? AND device_id=? AND year=? AND exhausted_at IS NULL",
                    (store_id, dev_id, year)).fetchone()
                if alloc:
                    cur.execute("UPDATE reference_allocations SET next_sequence=? WHERE id=?",
                                (max(nxt, alloc[1]), alloc[0]))

        # ---- أثر التحويل + مفاتيح منع التكرار
        cur.execute(
            build_insert("audit_log",
                         ["store_id", "user_id", "action", "entity_type", "entity_id",
                          "details", "created_at"],
                         {"entity_id": "NULL"}),
            (store_id, mig_id, "data.import", "migration",
             json.dumps({"source": "HFSQL-NewF10+NewF30", "tool": "convert_hfsql_data.py",
                         "categories": {k: v for k, v in results.items()},
                         "customers_total": len(shared["existing_ccp"])}, ensure_ascii=False),
             ts))
        for cfg in cfgs:
            cur.execute("INSERT OR REPLACE INTO app_settings (key, value, updated_at)"
                        " VALUES (?,?,?)",
                        (cfg["marker"], f"{ts} | convert_hfsql_data.py | "
                         f"contracts={results[cfg['code']]['contracts']}", ts))

        # ---- الإصلاح الختامي: الأقساط المعلقة للعقود غير المنتهية + حالات العقود
        fix_data = fix_anchor = None
        if not args.no_fix:
            fix_anchor = default_anchor(args.start)
            print(f"\nشهر بدء الاقتطاع للإصلاح: {fmt_ym(*fix_anchor)}")
            fix_data = compute_pending_fix(cur, store_id, fix_anchor, args.revive_rejected)
            if fix_has_changes(fix_data):
                apply_pending_fix(cur, fix_data, store_id, fix_anchor, ts)

        if args.dry_run:
            con.execute("ROLLBACK")
            print("\n[تجربة] تم التراجع عن كل شيء، لم يُحفظ أي تغيير.")
        else:
            fk = cur.execute("PRAGMA foreign_key_check").fetchall()
            if fk:
                con.execute("ROLLBACK")
                sys.exit(f"خطأ سلامة مراجع ({len(fk)} سجل) — تم التراجع عن كل شيء.")
            con.execute("COMMIT")
            print("\nتم الحفظ بنجاح.")
    except SystemExit:
        try:
            con.execute("ROLLBACK")
        except sqlite3.OperationalError:
            pass
        raise
    except Exception:
        try:
            con.execute("ROLLBACK")
            print("\nحدث خطأ، تم التراجع عن كل شيء ولم يتغير شيء في القاعدة.")
        except sqlite3.OperationalError:
            pass
        raise
    finally:
        con.close()

    # ---------------------------------------------------------------- الملخص
    for code, r in results.items():
        rescued = r.get("rescued_lines", 0)
        print(f"\nفئة {code}: عقود={r['contracts']} بنود={r['items']} "
              f"أقساط={r['installments']}"
              + (f" | إنقاذ أسطر RETOUR يتيمة عبر CCP: {rescued}" if rescued else "")
              + " | حالات: "
              + " | ".join(f"{STATUS_AR[k]}={v}" for k, v in sorted(r["statuses"].items())))
        print(f"  دفعات مسجّلة: نقدي={r['payments_cash']} "
              f"اقتطاع فعلي(RETOUR/Reglement)={r.get('payments_retour', 0)} "
              f"— الإجمالي في جدول الدفعات: {r['payments_cash'] + r.get('payments_retour', 0)}")
        print(f"  محاولات فاشلة EtatX=0 (تقرير فقط): {r.get('attempts', 0)} "
              f"| مقتطع بالعدادات بلا دليل: {r.get('counter_filled', 0)}")
    print(f"\nملاحظات التقرير: {len(shared['all_issues'])} | "
          f"فروقات متبقيات: {len(shared['all_balances'])}")

    # ---------------------------------------------------------------- حالة الدفع الشهرية لكل فئة
    print("\n=== حالة الدفع الشهرية (كما ستظهر في شاشة الاقتطاعات — اختر الشهر والفئة) ===")
    for cat_label, mrows in shared["monthly"].items():
        print(f"\n--- {cat_label} ---")
        print(f"{'الشهر':<9}{'الأقساط':>7}" + "".join(f"{STATUS_AR[st]:>10}" for st in STATUS_ORDER)
              + f"{'مبلغ المعلق':>14}")
        shown = 0
        for (y, m) in sorted(mrows):
            if shown >= 18:
                break
            row = mrows[(y, m)]
            total = sum(v[0] for v in row.values())
            line = f"{m:02d}/{y}"
            line = f"{line:<9}{total:>7}"
            for st in STATUS_ORDER:
                line += f"{row[st][0]:>10}"
            line += f"{row['pending'][1]:>14.0f}"
            print(line)
            shown += 1
        if len(mrows) > 18:
            print(f"  ... و{len(mrows) - 18} شهراً أخرى (التفصيل في تقرير CSV)")
    print("\n[كيف تظهر الاقتطاعات في البرنامج؟]")
    print("  1. شاشة الأقساط الشهرية تفتح افتراضياً على الشهر الحالي — الأقساط المعلقة")
    print("     للعقود غير المنتهية أُعيدت جدولتها لتبدأ من هذا الشهر (انظر قسم الإصلاح).")
    print("  2. استخدم فلتر الفئة لعرض فئة 10 أو فئة 30 وحدها — كل بند مرتبط بفئته.")
    print("  3. تصدير ETAT BALAYAGE يجلب الأقساط المعلقة فقط ويوجهها لحساب فئتها.")
    print("  4. مراجع فئة 30 ظاهرة ببادئة F30- ومراجع فئة 10 كما هي — لا خلط.")

    # ---------------------------------------------------------------- الإصلاح
    if fix_data:
        print_fix_report(fix_data, fix_anchor, args.dry_run)

    # ---------------------------------------------------------------- التقارير
    with open(paths["monthly"], "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["الفئة", "السنة", "الشهر", "عدد الأقساط"]
                   + [f"{STATUS_AR[st]} (عدد)" for st in STATUS_ORDER]
                   + [f"{STATUS_AR[st]} (مبلغ)" for st in STATUS_ORDER])
        for cat_label, mrows in shared["monthly"].items():
            for (y, m) in sorted(mrows):
                row = mrows[(y, m)]
                total = sum(v[0] for v in row.values())
                w.writerow([cat_label, y, m, total]
                           + [row[st][0] for st in STATUS_ORDER]
                           + [round(row[st][1], 2) for st in STATUS_ORDER])
    with open(paths["report"], "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["الفئة", "النوع", "المعرف", "الاسم", "التفصيل"])
        w.writerows(shared["all_issues"])
    with open(paths["balances"], "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["الفئة", "الزبون", "ID القديم", "المتبقي في النظام القديم",
                    "المستحق المحسوب", "الفرق"])
        w.writerows(shared["all_balances"])
    with open(paths["batches"], "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["الفئة", "IDTextLST", "ملف الدفعة (FichierLibelle)", "تاريخ الدفعة",
                    "عدد الأسطر", "عدد المقتطع", "مجموع المقتطع",
                    "عدد الفاشل", "مجموع الفاشل", "عدد أخرى", "مجموع أخرى",
                    "مجموع أسطر الدفعة", "Montant0 (المقتطع)", "Montant1 (الفاشل)",
                    "Montant2 (أخرى)", "MontantGen",
                    "فرق المقتطع", "فرق الفاشل", "فرق الإجمالي"])
        w.writerows(shared["batches"])
    if fix_data:
        write_fix_csv(fix_data, paths["fix"])
    print(f"\nتقارير التحويل:\n  {paths['report']}\n  {paths['balances']}\n  {paths['monthly']}"
          f"\n  {paths['batches']}"
          + (f"\n  {paths['fix']}" if fix_data else ""))

    by = Counter((r[0], r[1]) for r in shared["all_issues"])
    if by:
        print("\nأهم الملاحظات:")
        for (cat, kind), n in sorted(by.items(), key=lambda x: -x[1])[:12]:
            print(f"  [{cat}] {kind}: {n}")


if __name__ == "__main__":
    main()