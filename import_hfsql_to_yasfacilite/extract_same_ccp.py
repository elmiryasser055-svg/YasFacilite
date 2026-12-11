#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
extract_same_ccp.py — استخراج الزبائن الذين لديهم نفس رقم CCP (قاعدة YasFacilite)

أداة قراءة فقط: لا تعدّل القاعدة إطلاقاً. تُخرج تقريرين CSV + ملخصاً في الشاشة:

1) same_ccp_merged.csv — الزبائن الذين عقودهم تمتد على الفئتين معاً.
   هذا هو الشخص الواحد الذي كان له نفس رقم CCP في فئة 10 وفئة 30، فدُمِج
   في سجل واحد خلال التحويل (نفس ما يظهر في التقرير «CCP مكرر — دُمج»).
   كل سطر يعرض: الاسم، CCP، تفصيل عقود كل فئة، وملاحظات الزبون (تحتوي
   المراجع الأصلية لكل فئة).

   ملاحظة: الدمجات داخل الفئة الواحدة (نفس الشخص بدوسييهين في نفس الفئة)
   لا تظهر هنا لأن سجلاً واحداً بعقود في فئة واحدة فقط.

2) same_ccp_duplicates.csv — أي مجموعة سجلات زبائن مختلفة تشترك في نفس
   رقم الحساب (حتى لو اختلف المفتاح). بعد التحويل النظيف يجب أن يكون
   هذا الملف فارغاً — إن ظهرت أسطر فهناك تكرار فعلي في القاعدة يستحق المراجعة.

الاستعمال:
    python extract_same_ccp.py                                # القاعدة الافتراضية في AppData
    python extract_same_ccp.py --db "C:\\Users\\Dell\\AppData\\Roaming\\yasfacilite\\app.sqlite"
    python extract_same_ccp.py --out D:\\reports              # مكان حفظ التقارير
    python extract_same_ccp.py --max-print 30                 # أسطر أكثر في الشاشة

يعمل بلا أي مكتبة خارجية (Python 3.8+).
"""

import argparse
import csv
import os
import sqlite3
import sys
from collections import Counter
from itertools import groupby
from urllib.parse import quote

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def clean(text):
    """سطر واحد بدون فواصل أسطر (لملفات CSV وللعرض)."""
    if text is None:
        return ""
    return " ".join(str(text).split())


def open_db(path):
    """فتح القاعدة قراءة فقط (mode=ro) — لا يمكن للسكربت تغيير أي شيء."""
    if not os.path.isfile(path):
        sys.exit(
            "[خطأ] ملف القاعدة غير موجود:\n  " + path
            + "\nمرّر المسار الصحيح، مثال:\n"
              '  python extract_same_ccp.py --db "C:\\Users\\Dell\\AppData\\Roaming\\yasfacilite\\app.sqlite"'
        )
    uri = "file:" + quote(path.replace("\\", "/"), safe="/:") + "?mode=ro"
    try:
        conn = sqlite3.connect(uri, uri=True)
        conn.execute("SELECT 1")
    except sqlite3.Error:
        conn = sqlite3.connect(path)  # احتياطي — السكربت لا ينفذ أي كتابة في كل الأحوال
    conn.row_factory = sqlite3.Row
    return conn


def fetch_customers_by_ids(cur, ids):
    rows = []
    for i in range(0, len(ids), 500):
        chunk = [int(x) for x in ids[i:i + 500]]
        q = (
            "SELECT c.*, s.name AS store_name FROM customers c "
            "LEFT JOIN stores s ON s.id = c.store_id "
            "WHERE c.deleted_at IS NULL AND c.id IN ("
            + ",".join("?" * len(chunk)) + ")"
        )
        rows.extend(cur.execute(q, chunk).fetchall())
    return rows


def write_csv(path, fieldnames, rows):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)
    return path


def main():
    ap = argparse.ArgumentParser(
        description="استخراج الزبائن الذين لديهم نفس CCP — قراءة فقط، تقريران CSV")
    ap.add_argument(
        "--db",
        default=os.path.join(os.environ.get("APPDATA", ""), "yasfacilite", "app.sqlite"),
        help="مسار قاعدة yasfacilite (افتراضياً داخل AppData\\Roaming\\yasfacilite\\app.sqlite)")
    ap.add_argument("--out", default=".", help="مجلد حفظ التقارير (افتراضياً المجلد الحالي)")
    ap.add_argument("--max-print", type=int, default=15,
                    help="أقصى عدد أسطر معروضة لكل تقرير في الشاشة (افتراضي 15)")
    args = ap.parse_args()

    conn = open_db(args.db)
    cur = conn.cursor()

    # ------- معلومات عامة -------
    stores = {r["id"]: r["name"] for r in cur.execute("SELECT id, name FROM stores")}
    cats = {r["id"]: r["name"] for r in cur.execute(
        "SELECT id, name FROM categories WHERE deleted_at IS NULL ORDER BY id")}

    n_customers = cur.execute(
        "SELECT COUNT(*) FROM customers WHERE deleted_at IS NULL").fetchone()[0]
    n_null_cat = cur.execute(
        "SELECT COUNT(*) FROM contract_items WHERE deleted_at IS NULL AND category_id IS NULL"
    ).fetchone()[0]

    print("=" * 62)
    print("استخراج الزبائن ذوي نفس CCP — قراءة فقط من:")
    print("  " + os.path.abspath(args.db))
    print("=" * 62)
    print(f"الزبائن (غير المحذوفين): {n_customers}")
    print("الفئات في القاعدة:")
    for r in cur.execute(
            "SELECT id, name, ccp_account, ccp_key FROM categories "
            "WHERE deleted_at IS NULL ORDER BY id"):
        print(f"  #{r['id']} {r['name']} — الحساب {r['ccp_account']}/{r['ccp_key']}")
    if n_null_cat:
        print(f"[معلومة] بنود بلا فئة (category_id فارغ): {n_null_cat} — لا تدخل في تقرير الدمج")

    os.makedirs(args.out, exist_ok=True)

    # =====================================================
    # التقرير 1: عقود تمتد على الفئتين (الشخص الواحد بعد الدمج)
    # =====================================================
    merged_ids = [r["cid"] for r in cur.execute("""
        SELECT co.customer_id AS cid, COUNT(DISTINCT ci.category_id) AS ncat
        FROM contract_items ci
        JOIN contracts co ON co.id = ci.contract_id
        WHERE ci.deleted_at IS NULL AND co.deleted_at IS NULL
          AND ci.category_id IS NOT NULL
        GROUP BY co.customer_id
        HAVING COUNT(DISTINCT ci.category_id) > 1
        ORDER BY ncat DESC, cid
    """)]

    breakdown = {}
    for r in cur.execute("""
        SELECT co.customer_id AS cid, ci.category_id AS cat,
               COUNT(DISTINCT co.id) AS ncontracts, COUNT(ci.id) AS nitems
        FROM contract_items ci
        JOIN contracts co ON co.id = ci.contract_id
        WHERE ci.deleted_at IS NULL AND co.deleted_at IS NULL
          AND ci.category_id IS NOT NULL
        GROUP BY co.customer_id, ci.category_id
    """):
        breakdown.setdefault(r["cid"], {})[r["cat"]] = (r["ncontracts"], r["nitems"])

    cust_by_id = {c["id"]: c for c in fetch_customers_by_ids(cur, merged_ids)}

    merged_rows = []
    for cid in merged_ids:
        c = cust_by_id.get(cid)
        if c is None:
            continue
        bd = breakdown.get(cid, {})
        parts = [
            f"{cats.get(cat_id, '#' + str(cat_id))}: {nc} عقود/{ni} بنود"
            for cat_id, (nc, ni) in sorted(bd.items())
        ]
        merged_rows.append({
            "رقم الزبون": cid,
            "المحل": c["store_name"] if c["store_name"] else c["store_id"],
            "اللقب": c["last_name"],
            "الاسم": c["first_name"],
            "CCP": c["ccp"],
            "المفتاح": c["ccp_key"],
            "الهاتف": c["phone"] or "",
            "الفئات": " + ".join(cats.get(cat_id, "#" + str(cat_id)) for cat_id in sorted(bd)),
            "التفصيل": " | ".join(parts),
            "ملاحظات": clean(c["notes"]),
        })

    merged_csv = write_csv(
        os.path.join(args.out, "same_ccp_merged.csv"),
        ["رقم الزبون", "المحل", "اللقب", "الاسم", "CCP", "المفتاح", "الهاتف",
         "الفئات", "التفصيل", "ملاحظات"],
        merged_rows)

    print("-" * 62)
    print(f"التقرير 1 — عقود على الفئتين (نفس CCP في فئة 10 وفئة 30، بعد الدمج): {len(merged_rows)} زبوناً")
    for i, row in enumerate(merged_rows[:args.max_print], 1):
        name = f"{row['اللقب']} {row['الاسم']}"
        print(f"  {i}) {name} — CCP {row['CCP']}/{row['المفتاح']} — {row['التفصيل']}")
    if len(merged_rows) > args.max_print:
        print(f"  ... و{len(merged_rows) - args.max_print} زبوناً آخر (التفصيل الكامل في ملف CSV)")
    print(f"الملف: {merged_csv}")

    # =====================================================
    # التقرير 2: سجلات مختلفة بنفس رقم الحساب (فحص التكرار)
    # =====================================================
    dup_rows = cur.execute("""
        SELECT c.*, s.name AS store_name
        FROM customers c
        LEFT JOIN stores s ON s.id = c.store_id
        WHERE c.deleted_at IS NULL
          AND c.ccp_normalized IN (
              SELECT ccp_normalized FROM customers
              WHERE deleted_at IS NULL
              GROUP BY ccp_normalized HAVING COUNT(*) > 1
          )
        ORDER BY c.ccp_normalized, c.id
    """).fetchall()

    dup_csv_rows = []
    shown = 0
    for ccp_norm, members in groupby(dup_rows, key=lambda r: r["ccp_normalized"]):
        members = list(members)
        size = len(members)
        keys = "/".join(m["ccp_key"] for m in members)
        if shown < args.max_print:
            names = " ، ".join(f"{m['last_name']} {m['first_name']} (#{m['id']})" for m in members)
            print(f"  حساب {ccp_norm} بمفتاح {keys} — {size} سجلات: {names}")
        shown += 1
        for m in members:
            dup_csv_rows.append({
                "حساب بدون أصفار": ccp_norm,
                "حجم المجموعة": size,
                "رقم الزبون": m["id"],
                "المحل": m["store_name"] if m["store_name"] else m["store_id"],
                "اللقب": m["last_name"],
                "الاسم": m["first_name"],
                "CCP": m["ccp"],
                "المفتاح": m["ccp_key"],
                "الهاتف": m["phone"] or "",
                "ملاحظات": clean(m["notes"]),
            })
    if len(dup_rows) > args.max_print and shown > args.max_print:
        print(f"  ... و{shown - args.max_print} مجموعة أخرى (التفصيل في ملف CSV)")

    dup_csv = write_csv(
        os.path.join(args.out, "same_ccp_duplicates.csv"),
        ["حساب بدون أصفار", "حجم المجموعة", "رقم الزبون", "المحل", "اللقب", "الاسم",
         "CCP", "المفتاح", "الهاتف", "ملاحظات"],
        dup_csv_rows)

    n_groups = len({r["حساب بدون أصفار"] for r in dup_csv_rows}) if dup_csv_rows else 0
    print("-" * 62)
    if n_groups == 0:
        print("التقرير 2 — سجلات مختلفة بنفس الحساب: لا يوجد — القاعدة نظيفة من التكرار.")
    else:
        print(f"التقرير 2 — سجلات مختلفة بنفس الحساب: {n_groups} مجموعة ({len(dup_rows)} سجلاً)")
        print("  [تنبيه] هذه تكرارات حقيقية في القاعدة — راجع الملف وقرر الدمج يدوياً.")
    print(f"الملف: {dup_csv}")

    print("-" * 62)
    print("تم — القراءة فقط، لم تُعدّل القاعدة إطلاقاً.")
    conn.close()


if __name__ == "__main__":
    main()
