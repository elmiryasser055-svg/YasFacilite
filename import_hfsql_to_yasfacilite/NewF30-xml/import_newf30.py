#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
import_newf30.py — نقل بيانات النظام القديم Newf30 (فئة 30 — اقتطاع يوم 30 من الشهر)
من HFSQL / WINDEV (تصدير XML) إلى قاعدة SQLite للنظام الجديد (Drizzle schema)
+ إصلاح ظهور العقود غير المنتهية.

هذه النسخة مخصصة لفئة 30 وتعمل بجانب نسخة فئة 10 (import_newf10.py) على نفس
القاعدة دون تعارض — انظر «الدمج مع فئة 10» أدناه.

الاستيراد ينقل: الزبائن + العقود (الدوسييهات) + بنودها + الأقساط الشهرية بحالتها
+ الدفعات المسجّلة (ReglementLST) + عدادات المراجع لكل سنة.
كل بنود العقود تُربط بفئة اقتطاع واحدة (افتراضياً "فئة 30") يجب أن تكون
مسجلة مسبقاً في البرنامج الجديد بحساب CCP الخاص بها.
كتالوج المنتجات لا يُنقل (اسم الجهاز snapshot داخل بنود العقد).
يوم الاقتطاع يُقرأ من JrePrelev في ملفات XML، وما كان صفراً أو ناقصاً يُعتبر 30،
وتاريخ استحقاق فيفري يُقيَّد بطول الشهر (يوم 30 -> 28 أو 29).

بعد الاستيراد تُنفّذ تلقائياً خطوة «إصلاح الأقساط المعلقة» (تعطيلها بـ --no-fix):
  1) الأقساط المعلقة (pending) للعقود التي لم تنتهِ تُعاد جدولتها شهراً بشهر
     (قسط واحد شهرياً كما يفعل BALAYAGE) بدءاً من الشهر الحالي أو --start YYYY-MM،
     فتظهر فوراً في شاشة «الأقساط الشهرية» وتدخل تصدير ETAT BALAYAGE.
     العقود التي مواعيدها المعلقة مستقبلية سليمة لا تُمس، ولا يُمس أي قسط
     مقتطع/مدفوع/مرفوض تاريخياً، والمبالغ لا تتغير إطلاقاً.
  2) مزامنة حالة العقد والبند مع الحقيقة: عقد عليه أقساط مدينة -> active
     حتى لو كان TotalReste القديم صفراً، وعقد سُدّد بالكامل -> completed.
  3) تحديث dfin لبند العقد إلى تاريخ آخر قسط معلق بعد إعادة الجدولة.
  4) --revive-rejected: الأقساط «مرفوض» بلا دفعة مسجلة تعود إلى «معلق»
     فتدخل دورية الاقتطاع. المعارضة (opposition) والحساب المغلق
     (account_closed) لا تُحيى أبداً — تُحصّل يدوياً من شاشة الدفعات.

إصلاح قاعدة مستوردة سابقاً (بلا استيراد): --fix-only بدل --src.
والتشغيل متكرر بأمان: إن مرّ شهر ولم تُقتطع أقساط عقد ما، أعد الإصلاح
فتُدفع أقساطه إلى الشهر الجديد (نفس سلوك النظام القديم).

الملفات المطلوبة في مجلد --src (تصدير XML من WINDEV — الافتراضي
D:\\WebAppProjects\\YasCode\\YasCode_projects\\yasFacilite-bd\\NewF30-xml):
  ClientsLST.xml     الزبائن                          (إلزامي في وضع الاستيراد)
  AchatsLST.xml      العقود / الدوسييهات              (إلزامي في وضع الاستيراد)
  TextLIG.xml        أسطر الاقتطاع من ملفات RETOUR    (إلزامي في وضع الاستيراد)
  ReglementLST.xml   الدفعات المسجلة                  (إلزامي في وضع الاستيراد)
  LigneAchat.xml     أسطر الأجهزة                     (اختياري — لأسماء الأجهزة في البنود)
  ArticlesLST.xml    كتالوج الأجهزة                   (اختياري — يُقرأ فقط لأجل LigneAchat)

قواعد حالة الاقتطاع (EtatX وأكواد FamEtatCli):
  0 = مقتطع -> deducted        1 = مرفوض -> rejected
  2 = معارضة -> opposition     5 = حساب مغلق -> account_closed
  + دفعة ReglementLST مرتبطة بسطر مرفوض/معارض = دفع نقدي بديل (manual_paid)
    وتُسجل في جدول الدفعات — أما أسطر EtatX=0 (مقتطع عبر بريد الجزائر) فلا تُسجل
    في جدول الدفعات كي لا يُحسب المال مرتين.
  + قسط بلا سطر RETOUR ولا دفعة، لكن عدادات النظام القديم (NBEchREG) تقول مدفوع
    -> deducted مع تعليمه في التقرير.

الدمج مع فئة 10 في نفس القاعدة (عندما سبق تشغيل import_newf10.py):
  - الزبائن يُربطون بحساب CCP: من له عقود في الفئتين يُدمج في سجل زبون واحد،
    وعقود الفئتين تظهر تحت نفس الزبون كلٌّ بفئتها.
  - مراجع الدوسييهات المتقاطعة مع عقود موجودة في القاعدة تُزاح أرقامها تلقائياً
    بمقدار 100000 (404/2021 -> 100404/2021) كي لا تُفقد بيانات، والمرجع القديم
    يُحفظ في ملاحظات العقد. للتحكم: --seq-offset 0 (تعطيل الإزاحة؛ المتقاطع
    يُتجاهل ويُسجل في التقرير) أو --seq-offset N (إزاحة يدوية لكل السنوات).
  - أرقام وصول الدفعات القديمة تُسبق بـ OLD30- حتى لا تتعارض مع دفعات فئة 10 (OLD-).

التقارير الناتجة:
  import_newf30_report.csv    كل ملاحظات الترحيل سطراً بسطر
  import_newf30_balances.csv  مطابقة المتبقيات (القديم مقابل المحسوب) لكل زبون
  import_newf30_monthly.csv   حالة الدفع الشهرية: كل شهر/سنة وعدد الأقساط
                              في كل حالة ومبالغها — نفس ما تعرضه شاشة
                              "الأقساط الشهرية" عند اختيار نفس الشهر والسنة
  import_newf30_fix.csv       تفصيل إصلاح الأقساط المعلقة: القسط، الدوسييه،
                              الزبون، المبلغ، التاريخ القديم، التاريخ الجديد،
                              وكل تغيير لحالة عقد

الاستعمال:
  python import_newf30.py --db path/app.db --dry-run        (بمجلد XML الافتراضي)
  python import_newf30.py --db path/app.db
  python import_newf30.py --db app.db --no-fix              (بلا إصلاح)
  python import_newf30.py --db app.db --fix-only --dry-run  (إصلاح فقط)
  python import_newf30.py --db app.db --fix-only --start 2026-12 --revive-rejected

لا يحتاج أي مكتبة خارجية (Python 3.8+ فقط). عند أي خطأ يُتراجع عن كل شيء،
ويُنشأ نسخة احتياطية من القاعدة قبل أي حفظ.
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

# ---------------------------------------------------------------- إعدادات
MARKER_KEY = "newf30_import_done"      # مفتاح يمنع التشغيل مرتين
MIG_USER = "migration"                 # مستخدم يُنسب إليه كل شيء (معطل)
DEFAULT_JOUR = 30                      # يوم الاقتطاع الافتراضي لفئة 30
RECEIPT_PREFIX = "OLD30-"              # بادئة وصولات الدفعات القديمة (تمييزها عن دفعات فئة 10 OLD-)
DEFAULT_SRC = r"D:\WebAppProjects\YasCode\YasCode_projects\yasFacilite-bd\NewF30-xml"
SEQ_OFFSET_AUTO = 100000               # إزاحة مراجع الدوسييهات المتقاطعة مع عقود موجودة

# كود الحالة في النظام القديم -> حالة القسط في النظام الجديد
ETAT_STATUS = {0: "deducted", 1: "rejected", 2: "opposition", 5: "account_closed"}
ETAT_TXT = {0: "مقتطع", 1: "مرفوض", 2: "معارضة", 5: "حساب مغلق"}

# ---- إصلاح الأقساط المعلقة وحالات العقود (خطوة مدمجة بعد الاستيراد، أو --fix-only)
OWED_STATUSES = ("pending", "rejected", "opposition", "account_closed")
REVIVABLE = ("rejected",)          # الحالات التي يجوز إحياؤها بـ --revive-rejected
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
STATUS_ORDER = ["deducted", "pending", "manual_paid", "rejected", "opposition", "account_closed"]

REQUIRED_FILES = ["ClientsLST.xml", "AchatsLST.xml", "TextLIG.xml", "ReglementLST.xml"]
OPTIONAL_FILES = ["LigneAchat.xml", "ArticlesLST.xml"]

issues = []      # (النوع, المعرف, الاسم, التفصيل)
balances = []    # (الزبون, المعرف, المتبقي القديم, المستحق المحسوب, الفرق)


def issue(kind, ident, name, detail):
    issues.append((kind, str(ident), name, detail))


# ---------------------------------------------------------------- أدوات عامة
def clean(s):
    if s is None:
        return ""
    return re.sub(r"\s+", " ", s.replace("\\n", " ")).strip()


def num(s, default=0.0):
    """يقرأ رقماً قد يأتي بصيغة '1,5' أو '20099,0' أو فارغاً."""
    if s is None:
        return default
    s = s.strip().replace("\u00a0", "").replace(" ", "")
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


CUSTOMER_COLS = ["uuid", "store_id", "first_name", "last_name", "ccp", "ccp_key",
                 "ccp_normalized", "phone", "address", "notes", "is_active",
                 "created_at", "updated_at", "deleted_at", "version", "device_id"]
PAYMENT_COLS = ["uuid", "store_id", "customer_id", "contract_item_id",
                "installment_id", "amount", "payment_method", "payment_date",
                "receipt_number", "notes", "created_by", "created_at",
                "updated_at", "deleted_at", "version", "device_id"]


def ccp_digits(raw):
    return re.sub(r"\D", "", raw or "")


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
    """سنة مستحيلة في النظام القديم (خطأ إدخال مثل 2202 أو سنة قبل 1990)
    -> تُستبدل بالسنة البديلة (عادة سنة الدوسييه من مرجعه)."""
    now_y = datetime.now().year
    if y > now_y + 1 or y < 1990:
        return fallback
    return y


def strip_m_prefix(name):
    """'M.BRAHIMI ALI' -> 'BRAHIMI ALI' (أسطر RETOUR تحمل بادئة M.)."""
    return re.sub(r"^M\.\s*", "", name or "").strip()


def load_xml(path):
    """قراءة ملف XML متسامح: يدعم WINDEV_TABLE الكامل أو أجزاء منه."""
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
# إصلاح الأقساط المعلقة وحالات العقود
# ================================================================
def compute_pending_fix(cur, store_id, anchor, revive):
    """يحسب إعادة جدولة الأقساط المعلقة ومزامنة حالات العقود دون أي كتابة."""
    a_idx = ym_index(*anchor)
    rows = cur.execute(
        """SELECT id, contract_id, contract_item_id, customer_id, customer_name_snapshot,
                  customer_ccp_snapshot, reference, amount, status,
                  due_date, due_month, due_year, jour_prel, sort_order
           FROM installments
           WHERE store_id=? AND deleted_at IS NULL AND status!='split'""",
        (store_id,)).fetchall()
    cols = ("id", "contract_id", "item_id", "customer_id", "name", "ccp", "reference",
            "amount", "status", "due", "m", "y", "jour", "sort")
    insts = [dict(zip(cols, r)) for r in rows]

    by_contract = defaultdict(list)
    by_item = defaultdict(list)
    for i in insts:
        by_contract[i["contract_id"]].append(i)
        by_item[i["item_id"]].append(i)

    contracts = {r[0]: {"status": r[1], "ref": None}
                 for r in cur.execute("SELECT id, status FROM contracts WHERE store_id=?", (store_id,))}
    for r in cur.execute(
            """SELECT DISTINCT ci.contract_id, ci.reference
               FROM contract_items ci WHERE ci.store_id=? AND ci.deleted_at IS NULL""", (store_id,)):
        if r[0] in contracts and contracts[r[0]]["ref"] is None:
            contracts[r[0]]["ref"] = r[1]
    item_status = {r[0]: r[1] for r in cur.execute(
        "SELECT id, status FROM contract_items WHERE store_id=? AND deleted_at IS NULL", (store_id,))}

    inst_updates = {}         # معرف القسط -> {"due": (due, m, y)|None, "status": str|None}
    item_dfin = {}            # معرف البند -> آخر تاريخ معلق جديد
    flips_contract = []       # (معرف العقد، الحالة القديمة، الجديدة)
    flips_item = []           # (معرف البند، الحالة القديمة، الجديدة)
    csv_rows = []
    moved_contracts = set()
    n_moved = n_kept = 0
    owed_other_amount = 0.0
    owed_other_contracts = set()
    upcoming = defaultdict(lambda: [0, 0.0])   # مؤشر الشهر -> [العدد، المبلغ] بعد الإصلاح

    def queue_inst(i, ndue=None, nm=None, ny=None, nstatus=None):
        u = inst_updates.setdefault(i["id"], {"due": None, "status": None})
        if ndue:
            u["due"] = (ndue, nm, ny)
        if nstatus:
            u["status"] = nstatus

    for cid, ilist in sorted(by_contract.items()):
        # -- إحياء المرفوض (اختياري) قبل أي حساب
        if revive:
            for i in ilist:
                if i["status"] in REVIVABLE:
                    i["status"] = "pending"
                    queue_inst(i, nstatus="pending")
                    csv_rows.append(["إحياء مرفوض", i["id"], i["reference"], i["name"],
                                     i["ccp"], round(i["amount"] or 0, 2), "rejected -> pending",
                                     i["due"], i["due"],
                                     "مرفوض بلا دفعة — أُعيد لدورية الاقتطاع"])

        pending = [i for i in ilist if i["status"] == "pending"]
        other_owed = [i for i in ilist if i["status"] in NEVER_REVIVE] + \
                     ([] if revive else [i for i in ilist if i["status"] == "rejected"])
        for i in other_owed:
            owed_other_amount += i["amount"] or 0
            owed_other_contracts.add(cid)
        paid_n = sum(1 for i in ilist if i["status"] in ("deducted", "manual_paid"))

        # -- إعادة الجدولة
        if pending:
            pending.sort(key=lambda i: (i["y"], i["m"], i["sort"], i["id"]))
            if ym_index(pending[0]["y"], pending[0]["m"]) < a_idx:
                for k, i in enumerate(pending):
                    ny, nm = add_months_ym(anchor[0], anchor[1], k)
                    ndue = due_str(ny, nm, i["jour"] if 1 <= (i["jour"] or 0) <= 31
                                   else DEFAULT_JOUR)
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

        # -- مزامنة حالة العقد
        owed_n = len(pending) + len(other_owed)
        want = "active" if owed_n > 0 else ("completed" if paid_n > 0 else None)
        if want and cid in contracts and contracts[cid]["status"] in ("active", "completed") \
                and contracts[cid]["status"] != want:
            flips_contract.append((cid, contracts[cid]["status"], want))
            contracts[cid]["status"] = want

    # -- حالات البنود بنفس المنطق على مستوى البند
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
            "contracts_with_pending": sum(1 for ilist in by_contract.values()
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
    print("=== إصلاح العقود غير المنتهية (الأقساط المعلقة) ===")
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
        print(f"\n[بعد الحفظ] شاشة الأقساط الشهرية عند {fmt_ym(*anchor)} ستعرض هذه الأقساط فوراً،")
        print("وتصدير ETAT BALAYAGE لنفس الشهر يجلبها جميعاً؛ وبعد استيراد ملف RETOUR")
        print("تتحول الحالة إلى مقتطع/دفع يدوي كالعادة.")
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


def fix_only_main(args):
    """وضع --fix-only: إصلاح قاعدة مستوردة سابقاً دون استيراد (لا يحتاج --src)."""
    anchor = default_anchor(args.start)
    print(f"قاعدة البيانات: {args.db}")
    print("[وضع التجربة] لن يُحفظ أي تغيير." if args.dry_run
          else "وضع الإصلاح فقط (--fix-only) — بلا استيراد.")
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
    print(f"شهر بدء الاقتطاع: {fmt_ym(*anchor)} (الأقساط المعلقة ستنطلق من هذا الشهر، قسط شهرياً)")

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


# ---------------------------------------------------------------- البرنامج
def main():
    ap = argparse.ArgumentParser(
        description="نقل بيانات Newf30 (فئة 30) إلى النظام الجديد + إصلاح ظهور العقود غير المنتهية")
    ap.add_argument("--db", required=True, help="مسار قاعدة SQLite للنظام الجديد")
    ap.add_argument("--src", default=DEFAULT_SRC,
                    help="مجلد ملفات XML المصدّرة (افتراضياً مجلد NewF30-xml؛ لا يلزم مع --fix-only)")
    ap.add_argument("--dry-run", action="store_true", help="تجربة دون حفظ أي تغيير")
    ap.add_argument("--category", default="30", help="اسم فئة الاقتطاع الموجودة في البرنامج الجديد")
    ap.add_argument("--reg-method", choices=["cash", "other"], default="cash",
                    help="طريقة الدفع المسجلة للدفعات النقدية المستوردة (افتراضي: cash)")
    ap.add_argument("--store-id", type=int, default=None, help="معرف المحل (افتراضياً المحل الوحيد)")
    ap.add_argument("--report", default="import_newf30_report.csv", help="تقرير الملاحظات")
    ap.add_argument("--balances", default="import_newf30_balances.csv", help="تقرير مطابقة المتبقيات")
    ap.add_argument("--monthly", default="import_newf30_monthly.csv",
                    help="تقرير حالة الدفع الشهرية (شهر/سنة × حالة القسط)")
    ap.add_argument("--fix-only", action="store_true",
                    help="بدون استيراد: فقط إصلاح الأقساط المعلقة وحالات العقود في قاعدة مستوردة سابقاً")
    ap.add_argument("--no-fix", action="store_true",
                    help="أثناء الاستيراد: تعطيل خطوة إعادة جدولة الأقساط المعلقة وحالات العقود")
    ap.add_argument("--start", default=None,
                    help="شهر بدء الاقتطاع للإصلاح بصيغة YYYY-MM (افتراضياً الشهر الحالي)")
    ap.add_argument("--revive-rejected", action="store_true",
                    help="إعادة الأقساط المرفوضة بلا دفعة إلى 'معلق' لتدخل دورية الاقتطاع "
                         "(لا يشمل المعارضة ولا الحساب المغلق)")
    ap.add_argument("--seq-offset", type=int, default=None,
                    help="إزاحة أرقام دوسييهات فئة 30 لتجنب تعارض المراجع مع عقود موجودة "
                         "في القاعدة. الافتراضي تلقائي: 100000 للسنوات المتقاطعة فقط "
                         "وإلا 0. 0 = تعطيل الإزاحة، N = إزاحة يدوية لكل السنوات")
    ap.add_argument("--fix-report", default="import_newf30_fix.csv",
                    help="تقرير إصلاح الأقساط المعلقة سطراً بسطر")
    args = ap.parse_args()

    if not Path(args.db).exists():
        sys.exit(f"قاعدة البيانات غير موجودة: {args.db}")

    if args.fix_only:
        if args.no_fix:
            sys.exit("--fix-only و --no-fix لا يستعملان معاً.")
        return fix_only_main(args)

    if not args.src:
        sys.exit("حدد مجلد XML بـ --src، أو استخدم --fix-only لإصلاح قاعدة مستوردة سابقاً.")
    src = Path(args.src)
    missing = [f for f in REQUIRED_FILES if not (src / f).exists()]
    if missing:
        sys.exit("ملفات مفقودة في " + str(src) + " : " + ", ".join(missing))

    print("قراءة ملفات XML ...")
    clients = load_xml(src / "ClientsLST.xml")
    achats = load_xml(src / "AchatsLST.xml")
    lignes = load_xml(src / "TextLIG.xml")
    reglements = load_xml(src / "ReglementLST.xml")
    articles = load_xml(src / "ArticlesLST.xml") if (src / "ArticlesLST.xml").exists() else []
    ligne_achat = load_xml(src / "LigneAchat.xml") if (src / "LigneAchat.xml").exists() else []
    print(f"  زبائن={len(clients)} دوسييهات={len(achats)} "
          f"أسطر RETOUR={len(lignes)} دفعات={len(reglements)}"
          + (f" أجهزة={len(articles)} أسطر أجهزة={len(ligne_achat)}" if articles or ligne_achat else ""))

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

    # مراجع الدوسييهات المعروفة (لنقل الدفعات اليتيمة)
    all_drefs = set()
    for a in achats:
        d = parse_dossier(clean(a.get("DossierAchat")))
        if d:
            all_drefs.add(d)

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

    # ---- فئة الاقتطاع (يجب أن تكون مسجلة مسبقاً بحسابها)
    cat = cur.execute(
        "SELECT id, name, ccp_account, ccp_key FROM categories WHERE store_id=? AND name=?",
        (store_id, args.category.strip())).fetchone()
    if not cat:
        cat = cur.execute(
            "SELECT id, name, ccp_account, ccp_key FROM categories WHERE store_id=? AND trim(name)=?",
            (store_id, args.category.strip())).fetchone()
    if not cat:
        sys.exit(f"الفئة '{args.category}' غير موجودة في البرنامج الجديد. "
                 f"أنشئها أولاً من إعدادات البرنامج بحساب CCP الخاص بها ثم أعد التشغيل.")
    cat_id, cat_name, cat_ccp, cat_key = cat
    print(f"فئة الاقتطاع: #{cat_id} {cat_name} (حساب {cat_ccp}-{cat_key})")

    # ---- تقاطع مراجع الدوسييهات مع عقود موجودة (استيراد فئة أخرى سابقاً)
    new_drefs = set()
    for a in achats:
        d = parse_dossier(clean(a.get("DossierAchat")))
        if d and 1990 <= d[1] <= 2100 and d[0] > 0:
            new_drefs.add(d)
    existing_pairs = set(cur.execute(
        "SELECT year, sequence FROM contracts WHERE store_id=?", (store_id,)).fetchall())
    collide_years = {year for (_seq, year) in new_drefs if (year, _seq) in existing_pairs}
    if args.seq_offset is None:              # تلقائي: إزاحة السنوات المتقاطعة فقط
        seq_offset = SEQ_OFFSET_AUTO if collide_years else 0
        shift_years = set(collide_years)
    elif args.seq_offset > 0:                # يدوي: إزاحة كل السنوات
        seq_offset = args.seq_offset
        shift_years = {year for (_s, year) in new_drefs}
    else:                                    # --seq-offset 0: بلا إزاحة
        seq_offset, shift_years = 0, set()
    if seq_offset:
        yrs = ", ".join(str(y) for y in sorted(shift_years)[:8]) or "—"
        print(f"[إزاحة المراجع] أرقام دوسييهات السنوات ({yrs}) ستُزاح بمقدار {seq_offset}")
        print(f"  تجنباً للتعارض مع عقود موجودة في القاعدة — مثال: 404/2021 -> {seq_offset + 404}/2021،")
        print("  والمرجع القديم يُحفظ في ملاحظات العقد. لتعطيل الإزاحة: --seq-offset 0")
    elif collide_years:
        print("[تنبيه] مراجع دوسييهات فئة 30 تُقاطع عقوداً موجودة في السنوات: "
              + ", ".join(str(y) for y in sorted(collide_years)[:8]))
        print("  الإزاحة معطّلة (--seq-offset 0) — الدوسييهات المتقاطعة ستُتجاهل وتُسجل في التقرير.")

    fix_data = None       # نتيجة خطوة إصلاح الأقساط المعلقة (تُطبع بعد الحفظ)
    fix_anchor = None

    con.execute("BEGIN")
    try:
        # ---- منع التشغيل المزدوج
        if cur.execute("SELECT 1 FROM app_settings WHERE key=?", (MARKER_KEY,)).fetchone():
            if args.dry_run:
                print("[تنبيه] تم تشغيل الاستيراد على هذه القاعدة من قبل (وضع التجربة فقط).")
            else:
                sys.exit("تم تشغيل الاستيراد على هذه القاعدة من قبل. "
                         f"احذف المفتاح {MARKER_KEY} من app_settings إن كنت متأكداً.")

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
                (new_uuid(), store_id, MIG_USER, "!disabled!", "استيراد بيانات Newf30", ts, ts))
            mig_id = cur.lastrowid

        # ================================================================
        # 1) الزبائن — ClientsLST
        # ================================================================
        cust_by_id = {}            # IDClients (نص) -> customer_id
        cust_info = {}             # customer_id -> dict(ccp, key, name, jour)
        existing_ccp = {r[0]: r[1] for r in cur.execute(
            "SELECT ccp, id FROM customers WHERE store_id=? AND deleted_at IS NULL", (store_id,))}

        def insert_placeholder_customer(client_id, reason):
            digits = f"8{int(client_id or 0) % 1000000000:09d}"
            while digits.zfill(10) in existing_ccp:
                digits = str(int(digits) + 1)
            cur.execute(
                build_insert("customers", CUSTOMER_COLS,
                             {"phone": "NULL", "address": "NULL", "is_active": "1",
                              "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, "-", f"زبون قديم #{client_id}",
                 digits.zfill(10), "00", digits.lstrip("0") or "0", reason, ts, ts))
            cust_id = cur.lastrowid
            existing_ccp[digits.zfill(10)] = cust_id
            cust_info[cust_id] = {"ccp": digits.zfill(10), "key": "00",
                                  "name": f"زبون قديم #{client_id}", "jour": DEFAULT_JOUR}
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
                issue("زبون بلا اسم", cid, "", "وُضع 'زبون قديم' — يلزم تصحيحه يدوياً")
                last, first = f"زبون قديم {cid}", ""

            digits = ccp_digits(c.get("CCPClient"))
            notes = []
            if not digits:
                # زبون بلا CCP: رقم شكلي فريد حتى لا ينكسر فهرس التفرد
                digits = f"9{int(cid) % 1000000000:09d}"
                while digits.zfill(10) in existing_ccp:
                    digits = str(int(digits) + 1)
                issue("زبون بلا CCP", cid, full, f"أُسند له رقم شكلي {digits.zfill(10)}")
            ccp = digits.zfill(10)
            if ccp in existing_ccp and existing_ccp[ccp]:
                tgt = existing_ccp[ccp]
                if tgt not in cust_info:
                    # زبون موجود مسبقاً في القاعدة (استيراد فئة أخرى أو إدخال يدوي):
                    # نقرأ معطياته من القاعدة حتى لا تنكسر العقود المرتبطة به
                    r = cur.execute("SELECT ccp, ccp_key, last_name, first_name"
                                    " FROM customers WHERE id=?", (tgt,)).fetchone()
                    cust_info[tgt] = {
                        "ccp": r[0], "key": r[1] or "00",
                        "name": f"{r[2] or ''} {r[3] or ''}".strip().upper() or "زبون",
                        "jour": DEFAULT_JOUR}
                    issue("CCP مكرر — دُمج", cid, full,
                          "نفس CCP لزبون موجود مسبقاً في القاعدة (فئة أخرى) — "
                          "عقود فئة 30 رُبطت بنفس سجل الزبون")
                else:
                    issue("CCP مكرر — دُمج", cid, full,
                          "نفس CCP لزبون آخر — عقوده رُبطت بالزبون الموجود")
                cust_by_id[cid] = tgt
                continue
            if ccp in existing_ccp:
                continue

            key = ccp_digits(c.get("CCPCle")).zfill(2) or "00"
            state_code = inum(c.get("CodeFamEtatCli"), -1)
            jour = inum(c.get("JrePrelev"))

            notes.append("حالة الزبون في النظام القديم: "
                         + (ETAT_TXT.get(state_code, f"كود {state_code}") if state_code >= 0
                            else "غير معروفة"))
            if clean(c.get("NomCliAR")) or clean(c.get("PrenCliAR")):
                notes.append(("الاسم بالعربية: " + clean(c.get("NomCliAR")) + " "
                              + clean(c.get("PrenCliAR"))).strip())
            if clean(c.get("Mail")):
                notes.append(f"بريد: {clean(c.get('Mail'))}")
            if clean(c.get("CNINum")):
                cin_d = parse_date(c.get("CNIDate")) or ""
                notes.append(f"بطاقة تعريف: {clean(c.get('CNINum'))}"
                             + (f" — {clean(c.get('CNILieu'))}" if clean(c.get("CNILieu")) else "")
                             + (f" — {cin_d}" if cin_d else ""))
            old_rest = num(c.get("TotalReste"))
            old_solde = num(c.get("TotalSolde"))
            notes.append(f"أرصدة النظام القديم: متبقي={old_rest:g} رصيد={old_solde:g}")

            created = parse_date(c.get("CreerLe")) or ts[:10]
            created_at = f"{created} 12:00:00"
            cur.execute(
                build_insert("customers", CUSTOMER_COLS,
                             {"is_active": "1", "deleted_at": "NULL",
                              "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, first or "-", last, ccp, key,
                 digits.lstrip("0") or "0",
                 clean(c.get("Tel")) or None, clean(c.get("Adresse")) or None,
                 " | ".join(notes), created_at, created_at))
            cust_id = cur.lastrowid
            existing_ccp[ccp] = cust_id
            cust_by_id[cid] = cust_id
            cust_info[cust_id] = {"ccp": ccp, "key": key,
                                  "name": f"{last} {first}".strip().upper(),
                                  "jour": jour if 1 <= jour <= 31 else DEFAULT_JOUR}
        n_customers = len(cust_by_id)
        print(f"زبائن متوفرون بعد الربط: {n_customers} (من {len(clients)} سجل)")

        # ================================================================
        # 2) تجميع أسطر RETOUR والدفعات حسب الدوسييه
        # ================================================================
        lines_by_doss = defaultdict(list)
        for l in lignes:
            dref = parse_dossier(clean(l.get("pDoss")))
            if not dref or dref[1] < 1990 or dref[1] > 2100 or dref[0] <= 0:
                issue("سطر RETOUR بمرجع غير صالح", clean(l.get("IDTextLIG")),
                      strip_m_prefix(clean(l.get("pNom"))),
                      f"pDoss='{clean(l.get('pDoss'))}' — تجاهل")
                continue
            l["_ym"] = None
            y, mth = inum(l.get("AnneeX"), 0), inum(l.get("MoisX"), 0)
            if y >= 2000 and 1 <= mth <= 12:
                l["_ym"] = (y, mth)
            else:
                d = parse_date(l.get("pDate"))
                if d:
                    l["_ym"] = (int(d[:4]), int(d[5:7]))
            lines_by_doss[dref].append(l)

        regs_by_doss = defaultdict(list)
        regs_no_doss = []
        for g in reglements:
            dref = parse_dossier(clean(g.get("DossierAchat")))
            y, mth = inum(g.get("AnneeX"), 0), inum(g.get("MoisX"), 0)
            g["_ym"] = (y, mth) if (y >= 2000 and 1 <= mth <= 12) else None
            g["_date"] = parse_date(g.get("DateReg"))
            if dref and 1990 <= dref[1] <= 2100 and dref[0] > 0:
                regs_by_doss[dref].append(g)
            else:
                regs_no_doss.append(g)

        # ================================================================
        # 3) العقود والبنود والأقساط — AchatsLST
        # ================================================================
        seen_doss = {}
        processed_drefs = set()
        n_contracts = n_items = n_install = 0
        owed_by_cust = defaultdict(float)
        status_counter = Counter()
        years_seen = defaultdict(int)   # year -> max sequence
        # حالة الدفع الشهرية: (سنة، شهر) -> حالة -> [العدد، المبلغ]
        monthly_stats = defaultdict(lambda: defaultdict(lambda: [0, 0.0]))

        for a in sorted(achats, key=lambda r: inum(r.get("IDAchatsLST"))):
            dref = parse_dossier(clean(a.get("DossierAchat")))
            if not dref or dref[1] < 1990 or dref[1] > 2100 or dref[0] <= 0:
                issue("دوسييه بمرجع غير صالح", clean(a.get("IDAchatsLST")), "",
                      f"DossierAchat='{clean(a.get('DossierAchat'))}' — تجاهل")
                continue
            seq, year = dref
            if dref in seen_doss:
                issue("دوسييه مكرر في المصدر", seq, f"{seq}/{year}",
                      f"IDAchatsLST={clean(a.get('IDAchatsLST'))} — أُبقي الأول وتجاهل هذا")
                continue
            eff_seq = seq + (seq_offset if year in shift_years else 0)
            if cur.execute("SELECT 1 FROM contracts WHERE store_id=? AND year=? AND sequence=?",
                           (store_id, year, eff_seq)).fetchone():
                issue("مرجع دوسييه موجود مسبقاً في القاعدة", seq, f"{seq}/{year}",
                      f"يوجد عقد بالمرجع {eff_seq}/{year} — تجاهل السجل؛ "
                      "يمكن حل التقاطع بإزاحة أخرى عبر --seq-offset")
                continue

            client_id = str(inum(a.get("IDClients")))
            cust_id = cust_by_id.get(client_id)
            if cust_id is None:
                cust_id = insert_placeholder_customer(
                    client_id, "أُنشئ آلياً أثناء الترحيل: الدوسييه يشير لزبون غير موجود في ClientsLST")
                cust_by_id[client_id] = cust_id
                issue("زبون مفقود أُنشئ شكلياً", client_id, "",
                      f"الدوسييه {seq}/{year} يشير إلى زبون غير موجود في ClientsLST")

            info = cust_info[cust_id]
            date_achat = parse_date(a.get("DateAchats")) or ts[:10]
            created_at = f"{date_achat} 12:00:00"
            total_achat = num(a.get("TotalAchat"))
            old_rest = num(a.get("TotalReste"))
            remarque = clean(a.get("Remarque"))

            lines = sorted(lines_by_doss.get(dref, []),
                           key=lambda l: (l["_ym"] or (9999, 12),
                                          parse_date(l.get("pDate")) or "9999"))
            regs = sorted(regs_by_doss.get(dref, []),
                          key=lambda g: (g["_date"] or "9999", inum(g.get("IDReglement"))))

            # --- معطيات الخطة
            nb_ini = inum(a.get("NbEchINI"))
            mnt = num(a.get("MntPrelev"))
            ddebut = parse_date(a.get("DateDebut"))
            dfin_old = parse_date(a.get("DateFin"))
            jour = inum(a.get("JrePrelev")) or info["jour"] or DEFAULT_JOUR
            if not 1 <= jour <= 31:
                jour = DEFAULT_JOUR
            nb_avn = inum(a.get("NBEchAVN"))
            nb_reg_ct = inum(a.get("NBEchREG"))
            if nb_reg_ct > 9000:      # قيمة فاسدة مثل 65534 في القاعدة القديمة
                nb_reg_ct = 0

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
                    issue("سنة بداية مستحيلة", seq, f"{seq}/{year}",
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
                        issue("عدد الأقساط لا يطابق الفترة", seq, f"{seq}/{year}",
                              f"NbEchINI={nb_ini} بينما الفترة {ddebut}..{dfin_old} = {span} شهر — اعتُمد NbEchINI")
            elif mnt > 0 and total_achat >= mnt and inum(a.get("NbEchINI")) == 0:
                plan_mode = "plan"
                nb_ini = min(int(round(total_achat / mnt)), 120)
                if ddebut is None:
                    ddebut = date_achat
                y0, m0 = int(ddebut[:4]), int(ddebut[5:7])
                if y0 != san_year(y0, year):
                    issue("سنة بداية مستحيلة", seq, f"{seq}/{year}",
                          f"DateDebut={ddebut} — اعتُمدت سنة الدوسييه {year} بنفس الشهور")
                    y0 = san_year(y0, year)
                for k in range(nb_ini):
                    y2, m2 = add_months_ym(y0, m0, k)
                    slots.append({"sort": k + 1, "y": y2, "m": m2,
                                  "due": due_str(y2, m2, jour), "status": None,
                                  "amount": None, "line": None, "reg": None, "note": ""})
            elif lines:
                plan_mode = "lines"      # بلا خطة: الأسطر هي الحقيقة
                mnt = num(a.get("MntPrelev"))
                if mnt <= 0:
                    amts = [num(l.get("pMnt")) for l in lines if num(l.get("pMnt")) > 0]
                    mnt = Counter(amts).most_common(1)[0][0] if amts else 0
                for i, l in enumerate(lines):
                    if l["_ym"]:
                        y2, m2 = l["_ym"]
                    else:
                        d = parse_date(l.get("pDate")) or date_achat
                        y2, m2 = int(d[:4]), int(d[5:7])
                    if y2 != san_year(y2, year):
                        issue("سنة سطر RETOUR مستحيلة", seq, f"{seq}/{year}",
                              f"شهر {l['_ym']} — اعتُمدت سنة الدوسييه {year}")
                        y2 = san_year(y2, year)
                    slots.append({"sort": i + 1, "y": y2, "m": m2,
                                  "due": due_str(y2, m2, jour), "status": None,
                                  "amount": None, "line": l, "reg": None, "note": ""})
            else:
                plan_mode = "single"
                mnt = mnt if mnt > 0 else total_achat
                ys = san_year(int(date_achat[:4]), year)
                slots.append({"sort": 1, "y": ys, "m": int(date_achat[5:7]),
                              "due": due_str(ys, int(date_achat[5:7]), jour),
                              "status": None, "amount": None, "line": None, "reg": None,
                              "note": ""})
                if nb_ini > 1:
                    issue("دوسييه بعدد أقساط بلا خطة صالحة", seq, f"{seq}/{year}",
                          f"NbEchINI={nb_ini} بلا تواريخ/مبلغ — نُقل كدين واحد")

            ddebut_iso = slots[0]["due"] if slots else date_achat
            dfin = slots[-1]["due"] if slots else date_achat

            # --- إدخال العقد والبند
            status_c = "completed" if old_rest <= 0 else "active"
            notes_c = remarque or None
            if eff_seq != seq:
                old_ref = clean(a.get("DossierAchat"))
                notes_c = ((remarque + " | ") if remarque else "") + \
                    f"المرجع القديم في النظام القديم: {old_ref} (رُزح إلى {eff_seq}/{year})"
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
            if year not in shift_years:   # السنوات المُزاحة لا تدفع عدادات المراجع
                years_seen[year] = max(years_seen[year], seq)

            cur.execute(
                build_insert("contract_items",
                             ["uuid", "store_id", "contract_id", "product_id", "category_id",
                              "product_name_snapshot", "product_cost_price_snapshot",
                              "selling_price", "amount", "nbr_echeance", "jour_prel",
                              "ddebut", "dfin", "reference", "suffix", "status",
                              "created_at", "updated_at", "deleted_at", "version", "device_id"],
                             {"product_id": "NULL", "suffix": "1", "deleted_at": "NULL",
                              "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, contract_id, cat_id, product_name, None,
                 round(total_achat, 2), round(mnt, 2), max(len(slots), 1), jour,
                 ddebut_iso, dfin,
                 f"{eff_seq}/{year}" if eff_seq != seq else clean(a.get("DossierAchat")),
                 status_c, created_at, created_at))
            item_id = cur.lastrowid
            n_items += 1
            processed_drefs.add(dref)

            # --- ربط أسطر RETOUR بالأقساط
            # (في وضع الأسطر البنود بُنيت أصلاً من الأسطر — نربطها مباشرة)
            line_slot = {}
            if plan_mode == "lines":
                for s in slots:
                    if s["line"] is not None:
                        line_slot[clean(s["line"].get("IDTextLIG"))] = s
            else:
                for l in lines:
                    target = None
                    if l["_ym"]:
                        for s in slots:
                            if s["line"] is None and s["status"] is None and (s["y"], s["m"]) == l["_ym"]:
                                target = s
                                break
                    if target is None:
                        for s in slots:
                            if s["line"] is None and s["status"] is None:
                                target = s
                                break
                    if target is None:
                        last_y, last_m = (slots[-1]["y"], slots[-1]["m"]) if slots else (year, 1)
                        y2, m2 = add_months_ym(last_y, last_m, 1)
                        target = {"sort": len(slots) + 1, "y": y2, "m": m2,
                                  "due": due_str(y2, m2, jour), "status": None,
                                  "amount": None, "line": l, "reg": None,
                                  "note": "سطر RETOUR زائد عن الخطة"}
                        slots.append(target)
                        issue("سطر RETOUR زائد عن الخطة", seq, f"{seq}/{year}",
                              f"شهر {l['_ym']} مبلغ {num(l.get('pMnt')):g}")
                    else:
                        target["line"] = l
                    line_slot[clean(l.get("IDTextLIG"))] = target

            # --- ربط الدفعات بالأقساط
            extra_cash = []   # دفعات إضافية على قسط له بالفعل دفعة
            for g in regs:
                tl = clean(g.get("IDTextLIG"))
                target = None
                if tl in line_slot:
                    target = line_slot[tl]
                elif g["_ym"]:
                    for s in slots:
                        if s["reg"] is None and s["line"] is None and s["status"] is None \
                                and (s["y"], s["m"]) == g["_ym"]:
                            target = s
                            break
                if target is None:
                    for s in slots:
                        if s["reg"] is None and s["status"] is None:
                            target = s
                            break
                if target is None:
                    last_y, last_m = slots[-1]["y"], slots[-1]["m"]
                    y2, m2 = add_months_ym(last_y, last_m, 1)
                    target = {"sort": len(slots) + 1, "y": y2, "m": m2,
                              "due": due_str(y2, m2, jour), "status": None,
                              "amount": None, "line": None, "reg": g,
                              "note": "دفعة زائدة عن الخطة"}
                    slots.append(target)
                    issue("دفعة زائدة عن الخطة", seq, f"{seq}/{year}",
                          f"IDReglement={clean(g.get('IDReglement'))} مبلغ {num(g.get('Montant')):g}")
                elif target["reg"] is None:
                    target["reg"] = g
                else:
                    extra_cash.append((target, g))
                    issue("دفعات متعددة على نفس القسط", seq, f"{seq}/{year}",
                          f"IDReglement={clean(g.get('IDReglement'))}")

            # --- تسمية الحالات
            cash_rows = []   # (slot, reg) التي تُسجل كدفعات نقدية
            for s in slots:
                if s["line"] is not None:
                    code = inum(s["line"].get("EtatX"), -1)
                    base = ETAT_STATUS.get(code)
                    if base is None:
                        base = "rejected"
                        issue("كود حالة غير معروف", seq, f"{seq}/{year}",
                              f"EtatX={code} في سطر {clean(s['line'].get('IDTextLIG'))} — اعتُبر مرفوضاً")
                    s["status"] = base
                    amt = num(s["line"].get("pMnt"))
                    s["amount"] = amt if amt > 0 else mnt
                    if s["reg"] is not None:
                        if base == "deducted":
                            # الاقتطاع نجح عبر بريد الجزائر — المال عبر APC لا نقدياً
                            reg_amt = num(s["reg"].get("Montant"))
                            if abs(reg_amt - s["amount"]) > 0.01:
                                issue("مبلغ دفعة لا يطابق سطر مقتطع", seq, f"{seq}/{year}",
                                      f"IDReglement={clean(s['reg'].get('IDReglement'))} "
                                      f"دفعة={reg_amt:g} سطر={s['amount']:g}")
                        else:
                            s["status"] = "manual_paid"
                            cash_rows.append((s, s["reg"]))
                elif s["reg"] is not None:
                    code = inum(s["reg"].get("EtatX"), -1)
                    if code == 0:
                        s["status"] = "deducted"       # سجل خصم عبر بريد الجزائر
                    else:
                        s["status"] = "manual_paid"
                        cash_rows.append((s, s["reg"]))
                    amt = num(s["reg"].get("Montant"))
                    s["amount"] = amt if amt > 0 else mnt

            # --- العدادات القديمة (NBEchREG): تُملأ الأقساط المتبقية بلا دليل،
            #     بعد خصم ما ثبت دفعه بأسطر RETOUR أو دفعات مسجلة (تفادي الحساب المزدوج)
            if plan_mode == "plan":
                paid_evidence = sum(1 for s in slots
                                    if s["status"] in ("deducted", "manual_paid"))
                hint_fill = max(0, min(nb_reg_ct + nb_avn, len(slots)) - paid_evidence)
                for s in slots:
                    if hint_fill <= 0:
                        break
                    if s["status"] is None:
                        s["status"] = "deducted"
                        s["amount"] = mnt
                        hint_fill -= 1
                        issue("قسط مدفوع بلا دليل RETOUR", seq, f"{seq}/{year}",
                              f"القسط {s['sort']}/{len(slots)} اعتُبر مقتطعاً حسب NBEchREG={nb_reg_ct}")

            # --- الباقي: متوقف (دين)، وفي وضع القسط الواحد المتبقي هو الحقيقة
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
                        issue("دوسييه مدفوع بلا أقساط مسجلة", seq, f"{seq}/{year}",
                              f"المتبقي القديم={old_rest:g} — اعتُبر مقتطعاً بالكامل")

            # --- متبقي بلا خطة (وضع الأسطر): قسط إضافي بالمتبقي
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
                    issue("متبقي بلا خطة أقساط", seq, f"{seq}/{year}",
                          f"أُضيف قسط واحد بمبلغ {rest_left:g}")

            # --- إدخال الأقساط
            for s in slots:
                poste = None
                processed_date = None
                if s["line"] is not None:
                    poste = clean(s["line"].get("pFich")) or None
                    processed_date = parse_date(s["line"].get("pDate"))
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
                     f"{eff_seq}/{year}" if eff_seq != seq else clean(a.get("DossierAchat")),
                     jour, s["sort"], s["due"], s["m"], s["y"],
                     s["status"], poste, processed_date, created_at, created_at))
                s["_inst_id"] = cur.lastrowid
                n_install += 1
                status_counter[s["status"]] += 1
                mstat = monthly_stats[(s["y"], s["m"])][s["status"]]
                mstat[0] += 1
                mstat[1] += s["amount"] or 0
                if s["status"] in ("pending", "rejected", "opposition", "account_closed"):
                    owed_by_cust[cust_id] += s["amount"] or 0

            # --- الدفعات النقدية (ReglementLST): فقط التي لم تكن خصماً عبر APC
            for s, g in cash_rows + extra_cash:
                receipt = clean(g.get("IDReglement")) or f"N{s['sort']}-{eff_seq}-{year}"
                if cur.execute("SELECT 1 FROM payments WHERE store_id=? AND receipt_number=?",
                               (store_id, f"{RECEIPT_PREFIX}{receipt}")).fetchone():
                    issue("رقم وصل دفعة مكرر — لم تُنقل", receipt, clean(g.get("NomCliFR")),
                          f"دوسييه {seq}/{year}")
                    continue
                pay_date = g["_date"] or date_achat
                cur.execute(
                    build_insert("payments", PAYMENT_COLS,
                                 {"deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                    (new_uuid(), store_id, cust_id, item_id, s.get("_inst_id"),
                     round(num(g.get("Montant")), 2), args.reg_method, pay_date,
                     f"{RECEIPT_PREFIX}{receipt}",
                     f"{clean(g.get('FichierTXT'))} | دوسييه {seq}/{year} | "
                     f"{clean(g.get('NomCliFR'))}".strip(" |"),
                     mig_id, f"{pay_date} 12:00:00", f"{pay_date} 12:00:00"))

            # --- مطابقة المتبقي على مستوى الدوسييه
            owed = sum(s["amount"] or 0 for s in slots
                       if s["status"] in ("pending", "rejected", "opposition", "account_closed"))
            if abs(owed - max(old_rest, 0)) > 1 and plan_mode != "single":
                issue("فرق في متبقي الدوسييه", seq, f"{seq}/{year}",
                      f"القديم={max(old_rest, 0):g} المحسوب={owed:g}")

        # ================================================================
        # 4) دفعات بلا دوسييه معالج -> دفعات نقدية مستقلة لزبونها
        # ================================================================
        orphan_regs = list(regs_no_doss)
        for dref, regs_d in regs_by_doss.items():
            if dref not in all_drefs or dref not in processed_drefs:
                orphan_regs.extend(regs_d)
        for g in orphan_regs:
            cust_id = cust_by_id.get(str(inum(g.get("IDClients"))))
            if cust_id is None:
                issue("دفعة لزبون غير معروف — لم تُنقل", clean(g.get("IDReglement")),
                      strip_m_prefix(clean(g.get("NomCliFR"))),
                      f"الدوسييه '{clean(g.get('DossierAchat'))}' غير موجود")
                continue
            receipt = clean(g.get("IDReglement"))
            if cur.execute("SELECT 1 FROM payments WHERE store_id=? AND receipt_number=?",
                           (store_id, f"{RECEIPT_PREFIX}{receipt}")).fetchone():
                issue("رقم وصل دفعة مكرر — لم تُنقل", receipt,
                      strip_m_prefix(clean(g.get("NomCliFR"))),
                      f"الدوسييه '{clean(g.get('DossierAchat'))}'")
                continue
            amt = num(g.get("Montant"))
            date = g["_date"] or ts[:10]
            cur.execute(
                build_insert("payments", PAYMENT_COLS,
                             {"contract_item_id": "NULL", "installment_id": "NULL",
                              "deleted_at": "NULL", "version": "1", "device_id": "NULL"}),
                (new_uuid(), store_id, cust_id, round(amt, 2), args.reg_method, date,
                 f"{RECEIPT_PREFIX}{clean(g.get('IDReglement'))}",
                 f"{clean(g.get('FichierTXT'))} | دوسييه غير معالج '{clean(g.get('DossierAchat'))}' | "
                 f"{clean(g.get('NomCliFR'))}".strip(" |"),
                 mig_id, f"{date} 12:00:00", f"{date} 12:00:00"))

        # أسطر RETOUR لدوسييهات لم تُعالج (غير موجودة أو مكررة)
        for dref, lines_d in sorted(lines_by_doss.items()):
            if dref not in processed_drefs:
                issue("أسطر RETOUR لدوسييه غير معالج", dref[0], f"{dref[0]}/{dref[1]}",
                      f"{len(lines_d)} سطر — الدوسييه غير موجود في AchatsLST أو مكرر")

        # ================================================================
        # 5) مطابقة المتبقيات على مستوى الزبون
        # ================================================================
        for c in clients:
            cid = str(inum(c.get("IDClients")))
            cust_id = cust_by_id.get(cid)
            if cust_id is None:
                continue
            old_rest = num(c.get("TotalReste"))
            computed = owed_by_cust.get(cust_id, 0.0)
            if abs(computed - max(old_rest, 0)) > 1:
                balances.append((f"{clean(c.get('NomCliFR'))} {clean(c.get('PrenCliFR'))}".strip(),
                                 cid, max(old_rest, 0), round(computed, 2),
                                 round(computed - max(old_rest, 0), 2)))

        # ================================================================
        # 6) عدادات المراجع لكل سنة
        # ================================================================
        for year, max_seq in sorted(years_seen.items()):
            nxt = max_seq + 1
            row = cur.execute("SELECT next_sequence FROM reference_sequences WHERE store_id=? AND year=?",
                              (store_id, year)).fetchone()
            if row:
                nxt = max(nxt, row[0])
                cur.execute("UPDATE reference_sequences SET next_sequence=? WHERE store_id=? AND year=?",
                            (nxt, store_id, year))
            else:
                cur.execute("INSERT INTO reference_sequences (store_id, year, next_sequence, updated_at)"
                            " VALUES (?,?,?,?)", (store_id, year, nxt, ts))
            # نطاقات الأجهزة (إن وجد جهاز مسجل)
            for dev_id, in cur.execute(
                    "SELECT id FROM devices WHERE store_id=? AND is_active=1", (store_id,)).fetchall():
                alloc = cur.execute(
                    "SELECT id, next_sequence FROM reference_allocations"
                    " WHERE store_id=? AND device_id=? AND year=? AND exhausted_at IS NULL",
                    (store_id, dev_id, year)).fetchone()
                if alloc:
                    cur.execute("UPDATE reference_allocations SET next_sequence=? WHERE id=?",
                                (max(nxt, alloc[1]), alloc[0]))
                else:
                    cur.execute(
                        build_insert("reference_allocations",
                                     ["store_id", "device_id", "year", "range_start",
                                      "range_end", "next_sequence", "allocated_at"]),
                        (store_id, dev_id, year, 1, 9999, nxt, ts))

        # ================================================================
        # 7) أثر الترحيل
        # ================================================================
        n_customers = len(cust_by_id)
        cur.execute(
            build_insert("audit_log",
                         ["store_id", "user_id", "action", "entity_type", "entity_id",
                          "details", "created_at"],
                         {"entity_id": "NULL"}),
            (store_id, mig_id, "data.import", "migration",
             json.dumps({"source": "Newf30", "category": cat_name,
                         "seq_offset": seq_offset,
                         "shifted_years": sorted(shift_years),
                         "customers": n_customers, "contracts": n_contracts,
                         "items": n_items, "installments": n_install},
                        ensure_ascii=False), ts))
        cur.execute("INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?,?,?)",
                    (MARKER_KEY, ts, ts))
        if shift_years:
            cur.execute("INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?,?,?)",
                        ("newf30_shifted_years", json.dumps(sorted(shift_years)), ts))

        # ================================================================
        # 8) إصلاح الأقساط المعلقة وحالات العقود — يجعل العقود التي لم تنتهِ
        #    تظهر في الشهر الحالي وتدخل BALAYAGE (تعطيله بـ --no-fix)
        # ================================================================
        if not args.no_fix:
            fix_anchor = default_anchor(args.start)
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
    print(f"عقود: {n_contracts} | بنود: {n_items} | أقساط: {n_install}")
    if status_counter:
        print("حالات الأقساط: " + " | ".join(f"{k}={v}" for k, v in sorted(status_counter.items())))
    print(f"ملاحظات التقرير: {len(issues)} | فروقات متبقيات: {len(balances)}")

    # ---------------------------------------------------------------- حالة الدفع الشهرية
    # نفس التوزيع الذي تعرضه شاشة "الأقساط الشهرية" (debits:getMonthly):
    # الأقساط مجمعة على شهر/سنة الاستحقاق مع حالتها — الشاشة تفتح
    # افتراضياً على الشهر الحالي، فاختر الشهر والسنة من هذا الجدول لرؤية البيانات.
    if monthly_stats:
        print("\n=== حالة الدفع الشهرية (كما ستظهر في شاشة الاقتطاعات الشهرية) ===")
        head = f"{'الشهر':<9}{'الأقساط':>7}"
        for st in STATUS_ORDER:
            head += f"{STATUS_AR[st]:>9}"
        head += f"{'مبلغ المعلق':>14}"
        print(head)
        for (y, m) in sorted(monthly_stats):
            row = monthly_stats[(y, m)]
            total = sum(v[0] for v in row.values())
            line = f"{m:02d}/{y}"
            line = f"{line:<9}"
            line += f"{total:>7}"
            for st in STATUS_ORDER:
                line += f"{row[st][0]:>9}"
            line += f"{row['pending'][1]:>14.0f}"
            print(line)
        print("\n[كيف تظهر الاقتطاعات في البرنامج الجديد؟]")
        print("  1. افتح شاشة الأقساط الشهرية واختر الشهر والسنة من الجدول أعلاه")
        print("     (الشاشة تفتح افتراضياً على الشهر الحالي — البيانات المنقولة")
        print("      في أشهر قديمة فلن تظهر إلا بعد اختيار ذلك الشهر).")
        print("  2. أزرار الفلترة تُظهر كل حالة: مقتطع/مرفوض/معارضة/حساب مغلق.")
        print("  3. تصدير ETAT BALAYAGE لأي شهر يجلب الأقساط المعلقة (pending) فقط.")
        if fix_data:
            print("  4. الأقساط المعلقة أعيدت جدولتها للأشهر القادمة (انظر قسم الإصلاح")
            print("     أدناه) — الجدول أعلاه يبقى سجلاً تاريخياً لحالة كل شهر.")

    # ---------------------------------------------------------------- إصلاح الأقساط المعلقة
    if fix_data:
        print_fix_report(fix_data, fix_anchor, args.dry_run)

    with open(args.monthly, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["السنة", "الشهر", "عدد الأقساط"]
                   + [f"{STATUS_AR[st]} (عدد)" for st in STATUS_ORDER]
                   + [f"{STATUS_AR[st]} (مبلغ)" for st in STATUS_ORDER])
        for (y, m) in sorted(monthly_stats):
            row = monthly_stats[(y, m)]
            total = sum(v[0] for v in row.values())
            w.writerow([y, m, total]
                       + [row[st][0] for st in STATUS_ORDER]
                       + [round(row[st][1], 2) for st in STATUS_ORDER])
    print(f"تقرير حالة الدفع الشهرية: {args.monthly}")

    with open(args.report, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["النوع", "المعرف", "الاسم", "التفصيل"])
        w.writerows(issues)
    with open(args.balances, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["الزبون", "ID القديم", "المتبقي في النظام القديم", "المستحق المحسوب", "الفرق"])
        w.writerows(balances)
    print(f"تقرير الملاحظات: {args.report}")
    print(f"تقرير المتبقيات: {args.balances}")
    if fix_data:
        write_fix_csv(fix_data, args.fix_report)
        print(f"تقرير الإصلاح: {args.fix_report}")
    by = Counter(k for k, *_ in issues)
    for k, n in sorted(by.items(), key=lambda x: -x[1]):
        print(f"  {k}: {n}")


if __name__ == "__main__":
    main()
