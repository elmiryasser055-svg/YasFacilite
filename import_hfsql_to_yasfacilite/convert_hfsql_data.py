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

الاكتمال (لا فقدان):
  * كل دوسييه في AchatsLST يُنقل — لا تخطي بسبب التعارض (الإزاحة التلقائية
    تحل التعارض، والمرجع القديم يُحفظ في ملاحظات العقد).
  * كل سطر RETOUR (TextLIG) يُربط بقسطه أو يُسجّل في التقرير، وكل دفعة
    (ReglementLST) تُنقل أو تُسجّل — لا شيء يختفي بصمت.
  * مطابقة المتبقيات (القديم مقابل المحسوب) لكل زبون في تقرير مستقل.

حالات الاقتطاع الصحيحة (منع ظهور «معلق» لمقتطع تاريخياً):
  * EtatX من أسطر RETOUR: 0=مقتطع، 1=مرفوض، 2=معارضة، 5=حساب مغلق.
  * دفعة مسجّلة مرتبطة بسطر مرفوض/معارض = دفع نقدي بديل (manual_paid)
    وتُنشأ له وصل في جدول الدفعات ببادئة OLD10-/OLD30-.
  * عدادات النظام القديم (NBEchREG + NBEchAVN) تُستعمل لملء أقساط
    المدفوعة بلا دليل مباشر، بعد خصم ما ثبت دفعه (تفادي الحساب المزدوج).
  * إصلاح ختامي: الأقساط المعلقة للعقود التي لم تنتهِ تُعاد جدولتها شهراً
    بشهر بدءاً من الشهر الحالي (أو --start) فتظهر فوراً في الشاشة وتدخل
    BALAYAGE، وتُزامن حالات العقود والبنود مع الواقع.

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
MIG_USER = "migration"     # مستخدم الترحيل (معطل — لا يمكنه الدخول)
DEFAULT_SRC = "import_hfsql_to_yasfacilite"

# تعريف الفئتين — المصدر والمساحات
CATEGORY_DEFS = [
    dict(code="10", folder="NewF10-xml", default_name="فئة 10",
         default_jour=10, seq_shift=0, ref_prefix="", receipt_prefix="OLD10-",
         ph_digit="1", marker="newf10_import_done"),
    dict(code="30", folder="NewF30-xml", default_name="فئة 30",
         default_jour=30, seq_shift=SEQ_NS, ref_prefix="F30-",
         receipt_prefix="OLD30-", ph_digit="3", marker="newf30_import_done"),
]

# كود الحالة في النظام القديم -> حالة القسط في النظام الجديد
ETAT_STATUS = {0: "deducted", 1: "rejected", 2: "opposition", 5: "account_closed"}
ETAT_TXT = {0: "مقتطع", 1: "مرفوض", 2: "معارضة", 5: "حساب مغلق"}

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
OPTIONAL_FILES = ["LigneAchat.xml", "ArticlesLST.xml"]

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

    contracts = {r[0]: {"status": r[1], "ref": None}
                 for r in cur.execute(
                     "SELECT id, status FROM contracts WHERE store_id=?", (store_id,))}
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
        if want and cid in contracts and contracts[cid]["status"] in ("active", "completed") \
                and contracts[cid]["status"] != want:
            flips_contract.append((cid, contracts[cid]["status"], want))
            contracts[cid]["status"] = want

    for iid, ilist in sorted(by_item.items()):
        if iid not in item_status or item_status[iid] not in ("active", "completed"):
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


# ===__PART2__===
