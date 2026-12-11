#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
نقل بيانات HFSQL القديم (Newf10) إلى قاعدة SQLite الجديدة (الزبائن + العقود + الأقساط)
وتصنيف كل البنود في فئة واحدة (افتراضيًا: "فئة 10").

الملفات المطلوبة في مجلد --src (تصدير XML من WinDev):
    ClientsLST.xml   AchatsLST.xml   LigneAchat.xml   ReglementLST.xml
    ArticlesLST.xml  (اختياري: أسماء الأجهزة عندما يكون Libelle فارغًا في LigneAchat)

ما يفعله:
  1) الزبائن      : ClientsLST  -> customers   (CCP من 10 أرقام، مدمج عند التكرار)
  2) العقود       : كل ملف شراء (DossierAchat مثل 404/2021) -> contract + بند واحد
                    المرجع = FP + YY + NNNN + 1   (404/2021 -> FP2104041)
  3) الأقساط      : تُولَّد من (DateDebut, NbEchINI, MntPrelev) ثم تُحدَّد حالة كل قسط:
                    - من ReglementLST حسب EtatX: 0 مقتطع | 1 مرفوض | 2 معارضة | 5 حساب مغلق
                    - وإن كان عدد المقتطع في RESULT أقل من NBEchREG في AchatsLST،
                      يُكمَّل بأقدم الأقساط المعلّقة (سجلات RESULT الأقدم غير موجودة)
  4) المتبقي      : يُقارَن بـ TotalReste القديم ويُسجَّل أي فرق في التقرير.

لا يُنقل: العقود بلا اقتطاع CCP (TypeReglement=0)، العقود بلا زبون (IDClients=0)،
          الزبائن بلا CCP (عمود ccp إجباري في الـ schema). كلها تظهر في التقرير.

الاستعمال:
  python import_hfsql_cat10.py --db yasstore.db --src ./xml --dry-run
  python import_hfsql_cat10.py --db yasstore.db --src ./xml

لا يحتاج أي مكتبة خارجية (Python 3.8+).
"""
import argparse
import csv
import html
import json
import re
import shutil
import sqlite3
import sys
import uuid as uuidlib
from calendar import monthrange
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

# ---------------------------------------------------------------- إعدادات
DEFAULT_CATEGORY = "10"
SETTING_KEY = "hfsql_import_cat10_done"

# ReglementLST.EtatX  ->  installments.status
STATUS_BY_ETATX = {
    "0": "deducted",        # مقتطع
    "1": "rejected",        # مرفوض
    "2": "opposition",      # معارضة
    "5": "account_closed",  # حساب مغلق
}
# ClientsLST.CodeFamEtatCli (للملاحظات فقط)
CLIENT_STATE_LABEL = {"0": "مقتطع", "1": "مرفوض", "2": "معارضة", "5": "حساب مغلق"}

issues = []   # (النوع, المعرف, الاسم, التفصيل)


def issue(kind, ident, name, detail):
    issues.append((kind, ident, name, detail))


# ---------------------------------------------------------------- أدوات
BLOCK_RE = re.compile(r"<Table_Contenu>(.*?)</Table_Contenu>", re.S)
FIELD_RE = re.compile(
    r"<([A-Za-z_][\w.\-]*)\s*/>|<([A-Za-z_][\w.\-]*)>(.*?)</\2>", re.S)


def find_file(src, stem):
    for p in src.iterdir():
        if p.suffix.lower() == ".xml" and p.stem.lower() == stem.lower():
            return p
    return None


def load_table(path):
    """يقرأ تصدير WinDev حتى لو كان ملحقًا به ترويسة XSL أو غير مكتمل الإغلاق."""
    txt = Path(path).read_text(encoding="utf-8-sig", errors="replace")
    rows = []
    for block in BLOCK_RE.findall(txt):
        r = {}
        for m in FIELD_RE.finditer(block):
            if m.group(1):
                r[m.group(1)] = ""
            else:
                r[m.group(2)] = html.unescape(m.group(3)).strip()
        rows.append(r)
    return rows


def num(s, default=0.0):
    try:
        return float(str(s).replace(" ", "").replace(",", "."))
    except (TypeError, ValueError):
        return default


def to_int(s, default=0):
    return int(round(num(s, default)))


def parse_mdy(s):
    """M/D/YYYY -> date | None"""
    try:
        m, d, y = [int(x) for x in str(s).strip().split("/")]
        if y < 1990:
            return None
        return date(y, m, d)
    except Exception:
        return None


def add_months(d, k, day):
    y = d.year + (d.month - 1 + k) // 12
    m = (d.month - 1 + k) % 12 + 1
    return date(y, m, min(day, monthrange(y, m)[1]))


def prev_month(y, m):
    return (y - 1, 12) if m == 1 else (y, m - 1)


def norm_ccp(s):
    """'5452901' -> '0005452901' (10 أرقام). يعيد None إن كان غير صالح."""
    d = re.sub(r"\D", "", str(s or ""))
    if not d or len(d) > 10:
        return None
    return d.zfill(10)


def norm_key(s):
    d = re.sub(r"\D", "", str(s or ""))
    return d.zfill(2) if d else ""


def clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("\\n", " ")).strip()


def parse_dossier(s):
    m = re.match(r"\s*(\d+)\s*/\s*(\d{4})", s or "")
    return (int(m.group(2)), int(m.group(1))) if m else (None, None)


def split_name(row):
    last, first = clean(row.get("NomCliFR")), clean(row.get("PrenCliFR"))
    full = clean(row.get("NomPrenomFR"))
    if not last and full:
        parts = full.split(" ")
        last, first = parts[0], " ".join(parts[1:])
    return last or "-", first or "-"


# ---------------------------------------------------------------- الاستيراد
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True, help="مسار ملف SQLite")
    ap.add_argument("--src", required=True, help="مجلد ملفات XML")
    ap.add_argument("--category-name", default=DEFAULT_CATEGORY,
                    help="اسم الفئة الموجودة مسبقًا في جدول categories")
    ap.add_argument("--store-id", type=int, default=None,
                    help="افتراضيًا أول محل في جدول stores")
    ap.add_argument("--change-log", action="store_true",
                    help="كتابة سجل change_log لكل صف منقول (لتهيئة المزامنة v1.1)")
    ap.add_argument("--dry-run", action="store_true",
                    help="تجربة: ينفذ كل شيء ثم يتراجع دون حفظ")
    ap.add_argument("--report", default="import_report.csv")
    args = ap.parse_args()

    src = Path(args.src)
    if not src.is_dir():
        sys.exit(f"المجلد غير موجود: {src}")
    paths = {}
    for stem, required in (("ClientsLST", True), ("AchatsLST", True),
                           ("LigneAchat", True), ("ReglementLST", True),
                           ("ArticlesLST", False)):
        p = find_file(src, stem)
        if p is None and required:
            sys.exit(f"ملف مفقود: {stem}.xml في {src}")
        paths[stem] = p
    if not Path(args.db).exists():
        sys.exit(f"قاعدة البيانات غير موجودة: {args.db}")

    print("قراءة ملفات XML ...")
    clients = load_table(paths["ClientsLST"])
    achats = load_table(paths["AchatsLST"])
    lignes = load_table(paths["LigneAchat"])
    regls = load_table(paths["ReglementLST"])
    articles = load_table(paths["ArticlesLST"]) if paths["ArticlesLST"] else []
    print(f"  زبائن={len(clients)} مشتريات={len(achats)} بنود={len(lignes)} "
          f"نتائج اقتطاع={len(regls)} أصناف={len(articles)}")

    if not args.dry_run:
        bak = f"{args.db}.bak-{datetime.now():%Y%m%d-%H%M%S}"
        shutil.copy2(args.db, bak)
        print(f"نسخة احتياطية: {bak}")

    con = sqlite3.connect(args.db, isolation_level=None)
    con.execute("PRAGMA foreign_keys = ON")
    cur = con.cursor()
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    changes = []   # (table, uuid, row) لـ change_log

    def ins(table, row, track=True):
        cols = list(row)
        cur.execute(
            f"INSERT INTO {table} ({','.join(cols)}) "
            f"VALUES ({','.join('?' * len(cols))})", [row[c] for c in cols])
        rid = cur.lastrowid
        if track and "uuid" in row:
            changes.append((table, row["uuid"], dict(row, id=rid)))
        return rid

    cur.execute("BEGIN")
    try:
        if cur.execute("SELECT 1 FROM app_settings WHERE key=?",
                       (SETTING_KEY,)).fetchone():
            sys.exit("تم تشغيل هذا الاستيراد على هذه القاعدة من قبل. "
                     f"احذف المفتاح {SETTING_KEY} من app_settings إن كنت متأكدًا.")

        # ---- المحل والفئة والجهاز
        if args.store_id:
            store = cur.execute("SELECT id FROM stores WHERE id=?",
                                (args.store_id,)).fetchone()
        else:
            store = cur.execute("SELECT id FROM stores ORDER BY id LIMIT 1").fetchone()
        if not store:
            sys.exit("لا يوجد محل في جدول stores.")
        store_id = store[0]

        cat = cur.execute(
            "SELECT id, ccp_account, ccp_key FROM categories "
            "WHERE store_id=? AND name=? AND deleted_at IS NULL",
            (store_id, args.category_name)).fetchone()
        if not cat:
            names = [r[0] for r in cur.execute(
                "SELECT name FROM categories WHERE store_id=? AND deleted_at IS NULL",
                (store_id,))]
            sys.exit(f"الفئة '{args.category_name}' غير موجودة. الفئات الموجودة: {names}")
        category_id = cat[0]
        print(f"المحل={store_id} | الفئة='{args.category_name}' (id={category_id}, "
              f"CCP={cat[1]}-{cat[2]})")

        dev = cur.execute(
            "SELECT id FROM devices WHERE store_id=? AND is_active=1 ORDER BY id LIMIT 1",
            (store_id,)).fetchone()
        device_id = dev[0] if dev else None

        used_seq = {(y, s) for y, s in cur.execute(
            "SELECT year, sequence FROM contracts WHERE store_id=?", (store_id,))}
        used_ref = {r[0] for r in cur.execute(
            "SELECT reference FROM contract_items WHERE store_id=?", (store_id,))}
        existing_cust = {r[0]: r[1] for r in cur.execute(
            "SELECT ccp, id FROM customers WHERE store_id=? AND deleted_at IS NULL",
            (store_id,))}

        art_name = {a["IDArticles"]: clean(a.get("Libelle")) for a in articles}
        lines_by = defaultdict(list)
        for l in lignes:
            lines_by[l.get("IDAchatsLST", "")].append(l)

        # ---- نتائج الاقتطاع (بدون تكرار) مفهرسة بالشراء وبرقم الملف
        regs_by_id, regs_by_doss, seen_reg = defaultdict(list), defaultdict(list), set()
        etat_counter = Counter()
        for r in regls:
            rid = r.get("IDReglement")
            if rid in seen_reg:
                continue
            seen_reg.add(rid)
            etat_counter[r.get("EtatX", "")] += 1
            if r.get("IDAchats") not in (None, "", "0"):
                regs_by_id[r["IDAchats"]].append(r)
            regs_by_doss[clean(r.get("DossierAchat"))].append(r)
        print("توزيع EtatX في ReglementLST:", dict(etat_counter))

        # ---- CCP احتياطي من المشتريات إن كان ClientsLST بلا CCP
        achat_ccp = {}
        for a in achats:
            c = norm_ccp(a.get("CCPClient"))
            if c and a.get("IDClients") not in ("", "0"):
                achat_ccp.setdefault(a["IDClients"], (c, norm_key(a.get("CCPCle"))))

        # ---------------------------------------------------------- 1) الزبائن
        cust_map, cust_info = {}, {}
        ccp_to_id = dict(existing_cust)
        new_c, merged_c, skipped_c = 0, 0, 0
        for c in clients:
            idc = c.get("IDClients", "")
            last, first = split_name(c)
            fullname = clean(c.get("NomPrenomFR")) or f"{last} {first}".strip()
            ccp, key = norm_ccp(c.get("CCPClient")), norm_key(c.get("CCPCle"))
            if not ccp and idc in achat_ccp:
                ccp, key = achat_ccp[idc]
            if not ccp:
                skipped_c += 1
                issue("زبون بلا CCP", idc, fullname,
                      f"لم يُنقل (ccp إجباري). TotalReste={c.get('TotalReste')}")
                continue
            if ccp in ccp_to_id:
                cust_map[idc] = ccp_to_id[ccp]
                cust_info[idc] = (ccp, key, fullname)
                merged_c += 1
                issue("CCP مكرر/موجود", idc, fullname,
                      f"دُمج مع زبون موجود (CCP={ccp})")
                continue
            notes = [f"رقم الزبون في النظام القديم: {idc}"]
            st = c.get("CodeFamEtatCli", "")
            if st in CLIENT_STATE_LABEL and st != "0":
                notes.append(f"الحالة في النظام القديم: {CLIENT_STATE_LABEL[st]}")
            cni = " / ".join(x for x in (c.get("CNINum"), c.get("CNIDate"),
                                         c.get("CNILieu")) if x)
            if cni:
                notes.append(f"CNI: {cni}")
            if c.get("Mail"):
                notes.append(f"Mail: {c['Mail']}")
            cid = ins("customers", {
                "uuid": str(uuidlib.uuid4()), "store_id": store_id,
                "first_name": first, "last_name": last,
                "ccp": ccp, "ccp_key": key or "00", "ccp_normalized": ccp.lstrip("0"),
                "phone": c.get("Tel") or None, "address": c.get("Adresse") or None,
                "notes": " | ".join(notes), "is_active": 1,
                "created_at": now, "updated_at": now, "version": 1,
                "device_id": device_id})
            ccp_to_id[ccp] = cid
            cust_map[idc] = cid
            cust_info[idc] = (ccp, key, fullname)
            new_c += 1
        print(f"زبائن: جديد={new_c} مدموج/موجود={merged_c} بلا CCP (لم يُنقل)={skipped_c}")

        # ---------------------------------------------- 2) العقود + 3) الأقساط
        def sort_key(a):
            y, s = parse_dossier(a.get("DossierAchat"))
            return (y or 0, s or 0)

        stats = Counter()
        skipped_debt = {"cash": 0.0, "nocust": 0.0}
        remaining_total = 0.0
        max_seq = defaultdict(int)

        for a in sorted(achats, key=sort_key):
            ida = a.get("IDAchatsLST", "")
            doss = clean(a.get("DossierAchat"))
            idc = a.get("IDClients", "")
            reste_old = num(a.get("TotalReste"))

            if idc in ("", "0"):
                stats["مستبعد: بلا زبون"] += 1
                continue
            cust_id = cust_map.get(idc)
            if cust_id is None:
                stats["مستبعد: زبون لم يُنقل"] += 1
                skipped_debt["nocust"] += max(reste_old, 0)
                issue("عقد لزبون لم يُنقل", doss, idc,
                      f"المتبقي القديم={reste_old:.0f}")
                continue
            if a.get("TypeReglement") != "1":
                stats["مستبعد: بدون اقتطاع CCP"] += 1
                skipped_debt["cash"] += max(reste_old, 0)
                issue("عقد بدون اقتطاع CCP", doss, cust_info[idc][2],
                      f"لم يُنقل. إجمالي={a.get('TotalAchat')} "
                      f"المدفوع={a.get('TotalReg')} المتبقي={reste_old:.0f}")
                continue

            year, seq = parse_dossier(doss)
            n, amount = to_int(a.get("NbEchINI")), num(a.get("MntPrelev"))
            ddebut = parse_mdy(a.get("DateDebut"))
            if not year or n <= 0 or amount <= 0 or ddebut is None:
                stats["مستبعد: بيانات ناقصة"] += 1
                issue("عقد ببيانات ناقصة", doss, cust_info[idc][2],
                      f"NbEch={a.get('NbEchINI')} Mnt={a.get('MntPrelev')} "
                      f"DateDebut={a.get('DateDebut')}")
                continue
            if (year, seq) in used_seq:
                stats["مستبعد: رقم ملف مكرر"] += 1
                issue("رقم ملف مكرر", doss, cust_info[idc][2], "لم يُنقل")
                continue
            ref = f"FP{year % 100:02d}{seq:04d}1"
            if ref in used_ref:
                stats["مستبعد: مرجع مكرر"] += 1
                issue("مرجع مكرر", doss, cust_info[idc][2], ref)
                continue

            ccp_c, key_c, fullname = cust_info[idc]
            ccp_d, key_d = norm_ccp(a.get("CCPClient")), norm_key(a.get("CCPCle"))
            if ccp_d and ccp_d != ccp_c:
                issue("CCP الملف يخالف CCP الزبون", doss, fullname,
                      f"الملف={ccp_d} الزبون={ccp_c} (استُعمل CCP الملف في الأقساط)")
            snap_ccp, snap_key = (ccp_d or ccp_c), (key_d or key_c or "00")

            day = ddebut.day
            if to_int(a.get("JrePrelev")) not in (0, day):
                issue("يوم الاقتطاع يخالف DateDebut", doss, fullname,
                      f"JrePrelev={a.get('JrePrelev')} DateDebut={a.get('DateDebut')} "
                      f"(استُعمل يوم DateDebut)")

            net = num(a.get("TotalAchat")) or amount * n
            if abs(amount * n - net) > 1:
                issue("القسط×العدد ≠ إجمالي الشراء", doss, fullname,
                      f"{amount:.0f}×{n}={amount * n:.0f} مقابل TotalAchat={net:.0f}")

            # --- اسم الجهاز والتكلفة من LigneAchat إن كانت متسقة مع الإجمالي
            ls = lines_by.get(ida, [])
            prod_name, cost = "جهاز كهرومنزلي (بدون تفاصيل)", None
            if ls:
                line_sum = sum(num(l.get("Montant")) for l in ls)
                if abs(line_sum - net) <= 1 or abs(line_sum - num(a.get("TotalMnt"))) <= 1:
                    names = []
                    for l in ls:
                        nm = clean(l.get("Libelle")) or art_name.get(l.get("IDArticles"), "")
                        q = to_int(l.get("Qte"), 1)
                        if nm:
                            names.append(f"{nm} ×{q}" if q > 1 else nm)
                    if names:
                        prod_name = " + ".join(names)
                    cost = sum(num(l.get("PrixUnit")) * max(to_int(l.get("Qte"), 1), 1)
                               for l in ls) or None
                else:
                    issue("بنود LigneAchat لا تطابق الإجمالي", doss, fullname,
                          f"مجموع البنود={line_sum:.0f} الإجمالي={net:.0f} "
                          f"(لم تُستعمل أسماء/تكلفة البنود)")

            # --- توليد الأقساط
            inst = []
            for k in range(n):
                due = add_months(ddebut, k, day)
                inst.append({"k": k + 1, "due": due, "status": "pending",
                             "processed_at": None, "processed_date": None})
            by_month = {(i["due"].year, i["due"].month): i for i in inst}

            # --- حالات الأقساط من نتائج RESULT
            regs = regs_by_id.get(ida) or regs_by_doss.get(doss, [])
            regs = sorted(regs, key=lambda r: parse_mdy(r.get("DateReg")) or date(1990, 1, 1))
            for r in regs:
                d = parse_mdy(r.get("DateReg"))
                y, m = (d.year, d.month) if d else (to_int(r.get("AnneeX")), to_int(r.get("MoisX")))
                tgt = by_month.get((y, m)) or by_month.get(prev_month(y, m))
                st = STATUS_BY_ETATX.get(r.get("EtatX", ""))
                if st is None:
                    issue("EtatX غير معروف", doss, fullname,
                          f"EtatX={r.get('EtatX')} تاريخ={r.get('DateReg')}")
                    continue
                if tgt is None:
                    issue("نتيجة اقتطاع بلا قسط مطابق", doss, fullname,
                          f"{r.get('DateReg')} مبلغ={r.get('Montant')} EtatX={r.get('EtatX')}")
                    continue
                if tgt["status"] == "deducted":
                    if st == "deducted":
                        issue("اقتطاع مكرر لنفس الشهر", doss, fullname, r.get("DateReg"))
                    continue
                tgt["status"] = st
                tgt["processed_at"] = now
                tgt["processed_date"] = d.isoformat() if d else None
                if abs(num(r.get("Montant")) - amount) > 1 and st == "deducted":
                    issue("مبلغ مقتطع يخالف القسط", doss, fullname,
                          f"{r.get('DateReg')}: {r.get('Montant')} مقابل {amount:.0f}")

            # --- مطابقة العدد مع NBEchREG (سجلات RESULT الأقدم غير متوفرة)
            need = to_int(a.get("NBEchREG"))
            if need > n:
                issue("سُدِّد أكثر من عدد الأقساط", doss, fullname,
                      f"NBEchREG={need} من {n} | TotalReg={a.get('TotalReg')} "
                      f"TotalReste={a.get('TotalReste')}")
                need = n
            have = sum(1 for i in inst if i["status"] == "deducted")
            if have > need:
                issue("مقتطع في RESULT أكثر من NBEchREG", doss, fullname,
                      f"RESULT={have} NBEchREG={need} (أُبقيت حالات RESULT)")
            elif have < need:
                filled = 0
                for i in inst:
                    if have + filled >= need:
                        break
                    if i["status"] == "pending":
                        i["status"] = "deducted"
                        filled += 1
                stats["أقساط أُكمل اقتطاعها بالعدد (NBEchREG)"] += filled
                if have + filled < need:
                    issue("تعذّر إكمال عدد المقتطع", doss, fullname,
                          f"المطلوب={need} الممكن={have + filled}")

            deducted_n = sum(1 for i in inst if i["status"] == "deducted")
            remaining = sum(amount for i in inst if i["status"] != "deducted")
            if abs(remaining - max(reste_old, 0)) > 1:
                issue("المتبقي الجديد ≠ TotalReste القديم", doss, fullname,
                      f"جديد={remaining:.0f} قديم={reste_old:.0f}")
            remaining_total += remaining
            status = "completed" if deducted_n >= n else "active"

            # --- الإدراج
            adate = parse_mdy(a.get("DateAchats"))
            created = f"{adate.isoformat()} 12:00:00" if adate else now
            notes = [f"مستورد من النظام القديم | الملف {doss}"]
            if num(a.get("TotalRemise")) > 0:
                notes.append(f"تخفيض: {num(a['TotalRemise']):.0f}")
            if num(a.get("TotalAvance")) > 0:
                notes.append(f"دفعة أولى: {num(a['TotalAvance']):.0f}")
            if a.get("Remarque"):
                notes.append(a["Remarque"])

            contract_id = ins("contracts", {
                "store_id": store_id, "uuid": str(uuidlib.uuid4()),
                "customer_id": cust_id, "year": year, "sequence": seq,
                "status": status, "notes": " | ".join(notes),
                "created_at": created, "updated_at": now, "version": 1,
                "device_id": device_id})
            item_id = ins("contract_items", {
                "uuid": str(uuidlib.uuid4()), "store_id": store_id,
                "contract_id": contract_id, "product_id": None,
                "category_id": category_id,
                "product_name_snapshot": prod_name,
                "product_cost_price_snapshot": cost,
                "selling_price": net, "amount": amount, "nbr_echeance": n,
                "jour_prel": day, "ddebut": ddebut.isoformat(),
                "dfin": inst[-1]["due"].isoformat(),
                "reference": ref, "suffix": 1, "status": status,
                "created_at": created, "updated_at": now, "version": 1,
                "device_id": device_id})
            for i in inst:
                ins("installments", {
                    "uuid": str(uuidlib.uuid4()), "store_id": store_id,
                    "contract_item_id": item_id, "contract_id": contract_id,
                    "customer_id": cust_id,
                    "customer_ccp_snapshot": snap_ccp,
                    "customer_ccp_key_snapshot": snap_key,
                    "customer_name_snapshot": fullname,
                    "amount": amount, "reference": ref, "jour_prel": day,
                    "sort_order": i["k"], "due_date": i["due"].isoformat(),
                    "due_month": i["due"].month, "due_year": i["due"].year,
                    "status": i["status"],
                    "processed_at": i["processed_at"],
                    "processed_date": i["processed_date"],
                    "created_at": created, "updated_at": now, "version": 1,
                    "device_id": device_id})
                stats[f"قسط {i['status']}"] += 1
            used_seq.add((year, seq))
            used_ref.add(ref)
            max_seq[year] = max(max_seq[year], seq)
            stats["عقود منقولة"] += 1

        # ---- عدّاد المراجع حتى لا يتعارض مع العقود الجديدة في التطبيق
        for y, mx in max_seq.items():
            row = cur.execute(
                "SELECT id, next_sequence FROM reference_sequences "
                "WHERE store_id=? AND year=?", (store_id, y)).fetchone()
            if row:
                if row[1] <= mx:
                    cur.execute("UPDATE reference_sequences SET next_sequence=?, "
                                "updated_at=? WHERE id=?", (mx + 1, now, row[0]))
            else:
                ins("reference_sequences", {"store_id": store_id, "year": y,
                                            "next_sequence": mx + 1,
                                            "updated_at": now}, track=False)

        # ---- سجل التدقيق + change_log + علامة الإنجاز
        ins("audit_log", {"store_id": store_id, "user_id": None,
                          "action": "import.hfsql", "entity_type": "import",
                          "entity_id": None,
                          "details": json.dumps(dict(stats), ensure_ascii=False),
                          "created_at": now}, track=False)
        if args.change_log:
            cur.executemany(
                "INSERT INTO change_log (uuid,table_name,operation,data,store_id,"
                "device_id,synced_at,created_at) VALUES (?,?,'insert',?,?,?,NULL,?)",
                [(u, t, json.dumps(r, ensure_ascii=False, default=str),
                  store_id, device_id, now) for t, u, r in changes])
            print(f"change_log: {len(changes)} سجل")
        cur.execute("INSERT INTO app_settings (key,value) VALUES (?,?)",
                    (SETTING_KEY, now))

        print("\n===== الملخص =====")
        for k, v in sorted(stats.items()):
            print(f"  {k}: {v}")
        print(f"  المتبقي الإجمالي للعقود المنقولة: {remaining_total:,.0f} دج")
        print(f"  ديون عقود بلا اقتطاع CCP (لم تُنقل): {skipped_debt['cash']:,.0f} دج")
        print(f"  ديون عقود زبائن لم يُنقلوا: {skipped_debt['nocust']:,.0f} دج")

        if args.dry_run:
            con.execute("ROLLBACK")
            print("\n[تجربة] تم التراجع عن كل شيء، لم يُحفظ أي تغيير.")
        else:
            con.execute("COMMIT")
            print("\nتم الحفظ بنجاح.")
    except SystemExit:
        con.execute("ROLLBACK")
        raise
    except Exception:
        con.execute("ROLLBACK")
        print("\nحدث خطأ، تم التراجع عن كل شيء ولم يتغير شيء في القاعدة.")
        raise
    finally:
        con.close()

    with open(args.report, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["النوع", "المعرف", "الاسم", "التفصيل"])
        w.writerows(issues)
    by = Counter(k for k, *_ in issues)
    print(f"\nتقرير المشاكل: {args.report} ({len(issues)} ملاحظة)")
    for k, n in by.most_common():
        print(f"  {k}: {n}")


if __name__ == "__main__":
    main()
