#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
fix_pending_dates.py — إصلاح ظهور العقود غير المنتهية بعد ترحيل Newf10

المشكلة:
  بعد الاستيراد، الأقساط المعلقة (pending) تحتفظ بتواريخ الخطة القديمة
  (مثلاً 2022-2024)، فشاشة "الأقساط الشهرية" للشهر الحالي لا تعرض شيئاً
  للعقود التي ما زالت لم تنتهِ، وتصدير ETAT BALAYAGE لا يجلب لها شيئاً.
  كما أن حالة العقد في الاستيراد تُقرأ من TotalReste القديم، فعقد
  متبقيّه محسوب على أقساطه لكن TotalReste=0 يُسجَّل "منتهياً" ولا يظهر أصلاً.

ما يفعله هذا السكربت:
  1) إعادة جدولة الأقساط المعلقة: لكل عقد ما زال عليه أقساط معلقة بتواريخ
     سابقة لشهر البداية، تُرتَّب أقساطه المعلقة وتُوزَّع شهراً بشهر
     (قسط واحد شهرياً كما يفعل BALAYAGE) بدءاً من شهر البداية.
     العقود التي مواعيدها المعلقة كلها في المستقبل لا تُمَس.
  2) مزامنة حالة العقد والبند مع الحقيقة: عقد عليه أقساط مدينة (معلق/
     مرفوض/معارضة/حساب مغلق) -> active حتى لو كان TotalReste القديم صفراً؛
     وعقد سُدّد بالكامل -> completed. لا تُمس العقود الملغاة أو بحالة أخرى.
  3) تحديث dfin لبند العقد ليصبح تاريخ آخر قسط معلق بعد إعادة الجدولة.
  4) --revive-rejected (اختياري): الأقساط "مرفوض" بلا دفعة مسجلة تعود
     إلى "معلق" فتدخل دورية الاقتطاع من جديد. المعارضة (opposition)
     والحساب المغلق (account_closed) لا تُحيى أبداً لأن الاقتطاع عليها
     متوقف فعلاً في بريد الجزائر — تُحصَّل يدوياً من شاشة الدفعات.

ملاحظات:
  - التشغيل آمن ومتكرر: عقود أُصلحت سابقاً وتواريخها >= شهر البداية
    لن تُمس في التشغيل التالي؛ وإن مرّ شهر ولم تُقتطع أقساط عقود
    معينة، فتشغيل السكربت مجدداً يدفعها للشهر الجديد (نفس سلوك النظام القديم).
  - عند أي خطأ يُتراجع عن كل شيء، ويُنشأ نسخة احتياطية قبل أي كتابة.

الاستعمال:
  python fix_pending_dates.py --db "C:\\Users\\Dell\\AppData\\Roaming\\yasfacilite\\app.sqlite" --dry-run
  python fix_pending_dates.py --db "C:\\Users\\Dell\\AppData\\Roaming\\yasfacilite\\app.sqlite"
  python fix_pending_dates.py --db app.sqlite --start 2026-12 --revive-rejected

لا يحتاج أي مكتبة خارجية (Python 3.8+ فقط).
"""
import argparse
import calendar
import csv
import json
import os
import shutil
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime

# ---------------------------------------------------------------- ثوابت
STATUS_AR = {
    "deducted": "مقتطع",
    "pending": "معلق",
    "rejected": "مرفوض",
    "opposition": "معارضة",
    "account_closed": "حساب مغلق",
    "manual_paid": "دفع يدوي",
    "split": "مقسّم",
}
OWED_STATUSES = ("pending", "rejected", "opposition", "account_closed")
REVIVABLE = ("rejected",)          # الحالات التي يجوز إحياؤها بـ --revive-rejected
NEVER_REVIVE = ("opposition", "account_closed")


def now_ts():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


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


# ---------------------------------------------------------------- البرنامج
def main():
    ap = argparse.ArgumentParser(
        description="إعادة جدولة الأقساط المعلقة للعقود غير المنتهية + مزامنة حالات العقود")
    ap.add_argument("--db", required=True, help="مسار قاعدة SQLite للنظام الجديد")
    ap.add_argument("--start", default=None,
                    help="شهر بدء الاقتطاع بصيغة YYYY-MM (افتراضياً الشهر الحالي)")
    ap.add_argument("--dry-run", action="store_true", help="تجربة دون حفظ أي تغيير")
    ap.add_argument("--store-id", type=int, default=None, help="معرف المحل (افتراضياً المحل الوحيد)")
    ap.add_argument("--revive-rejected", action="store_true",
                    help="إعادة الأقساط المرفوضة بلا دفعة إلى 'معلق' لتدخل دورية الاقتطاع "
                         "(لا يشمل المعارضة ولا الحساب المغلق)")
    ap.add_argument("--report", default="fix_pending_dates_report.csv",
                    help="تقرير التغييرات سطراً بسطر")
    args = ap.parse_args()

    if not os.path.exists(args.db):
        sys.exit(f"قاعدة البيانات غير موجودة: {args.db}")

    anchor = parse_ym(args.start) if args.start else None
    if args.start and anchor is None:
        sys.exit("صيغة --start يجب أن تكون YYYY-MM مثل 2026-12")
    if anchor is None:
        t = datetime.now()
        anchor = (t.year, t.month)
    a_idx = ym_index(*anchor)

    print(f"قاعدة البيانات: {args.db}")
    if args.dry_run:
        print("[وضع التجربة] لن يُحفظ أي تغيير.")

    con = sqlite3.connect(args.db, isolation_level=None)
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    cur = con.cursor()

    # ---- المحل
    if args.store_id:
        row = cur.execute("SELECT id, name FROM stores WHERE id=?", (args.store_id,)).fetchone()
    else:
        row = cur.execute("SELECT id, name FROM stores ORDER BY id LIMIT 1").fetchone()
    if not row:
        sys.exit("لا يوجد محل في قاعدة البيانات.")
    store_id, store_name = row
    print(f"المحل: #{store_id} {store_name}")
    print(f"شهر بدء الاقتطاع: {fmt_ym(*anchor)} (الأقساط المعلقة ستنطلق من هذا الشهر، قسط شهرياً)")

    # ---- قراءة كل الأقساط غير المحذوفة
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
    print(f"أقساط في القاعدة: {len(insts)}")

    by_contract = defaultdict(list)
    by_item = defaultdict(list)
    for i in insts:
        by_contract[i["contract_id"]].append(i)
        by_item[i["item_id"]].append(i)

    contracts = {r[0]: {"status": r[1], "ref": None}
                 for r in cur.execute("SELECT id, status FROM contracts WHERE store_id=?", (store_id,))}
    for r in cur.execute(
            """SELECT DISTINCT ci.contract_id, ci.reference
               FROM contract_items ci WHERE ci.store_id=? AND ci.deleted_at IS NULL""",
            (store_id,)):
        if r[0] in contracts and contracts[r[0]]["ref"] is None:
            contracts[r[0]]["ref"] = r[1]
    item_status = {r[0]: r[1] for r in cur.execute(
        "SELECT id, status FROM contract_items WHERE store_id=? AND deleted_at IS NULL", (store_id,))}

    # ================================================================
    # الحساب: لكل عقد — هل نعيد الجدولة؟ وما الحالة الصحيحة؟
    # ================================================================
    inst_updates = {}         # installment id -> {"due": (due,y,m)|None, "status": str|None, "row": inst}
    item_dfin = {}            # item_id -> آخر تاريخ معلق جديد
    flips_contract = []       # (contract_id, old, new)
    flips_item = []           # (item_id, old, new)
    csv_rows = []

    moved_contracts = set()
    n_moved = n_kept_contracts = 0
    owed_other_amount = 0.0
    owed_other_contracts = set()
    upcoming = defaultdict(lambda: [0, 0.0])   # idx -> [عدد، مبلغ] بعد الإصلاح

    def queue_inst(i, ndue=None, nm=None, ny=None, nstatus=None):
        u = inst_updates.setdefault(i["id"], {"due": None, "status": None, "row": i})
        if ndue:
            u["due"] = (ndue, nm, ny)
        if nstatus:
            u["status"] = nstatus

    for cid, ilist in sorted(by_contract.items()):
        # -- إحياء المرفوض (اختياري) قبل أي حساب
        if args.revive_rejected:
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
                     ([] if args.revive_rejected else [i for i in ilist if i["status"] == "rejected"])
        for i in other_owed:
            owed_other_amount += i["amount"] or 0
            owed_other_contracts.add(cid)
        paid_n = sum(1 for i in ilist if i["status"] in ("deducted", "manual_paid"))

        # -- إعادة الجدولة
        if pending:
            pending.sort(key=lambda i: (i["y"], i["m"], i["sort"], i["id"]))
            first_idx = ym_index(pending[0]["y"], pending[0]["m"])
            if first_idx < a_idx:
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
                n_kept_contracts += 1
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

    # -- حالات البنود (contract_items) بنفس المنطق على مستوى البند
    for iid, ilist in sorted(by_item.items()):
        if iid not in item_status or item_status[iid] not in ("active", "completed"):
            continue
        owed_n = sum(1 for i in ilist if i["status"] in OWED_STATUSES)
        paid_n = sum(1 for i in ilist if i["status"] in ("deducted", "manual_paid"))
        want = "active" if owed_n > 0 else ("completed" if paid_n > 0 else None)
        if want and item_status[iid] != want:
            flips_item.append((iid, item_status[iid], want))
            item_status[iid] = want

    # ================================================================
    # الطباعة
    # ================================================================
    print()
    print("=== خلاصة الفحص ===")
    contracts_with_pending = sum(1 for ilist in by_contract.values()
                                 if any(i["status"] == "pending" for i in ilist))
    print(f"عقود عليها أقساط معلقة (لم تنتهِ): {contracts_with_pending}")
    print(f"عقود أعيدت جدولتها لتبدأ من {fmt_ym(*anchor)}: {len(moved_contracts)}")
    print(f"أقساط أعيدت جدولتها: {n_moved}")
    print(f"عقود مواعيدها المعلقة مستقبلية سليمة — لم تُمس: {n_kept_contracts}")
    if flips_contract:
        to_active = sum(1 for c in flips_contract if c[2] == "active")
        to_completed = sum(1 for c in flips_contract if c[2] == "completed")
        print(f"حالات العقود المعدلة: {len(flips_contract)} "
              f"(إلى نشط: {to_active} — إلى منتهٍ: {to_completed}) + بنود: {len(flips_item)}")
    if owed_other_contracts:
        print(f"[تنبيه] {len(owed_other_contracts)} عقداً ما زالت مدينة بمبالغ عبر "
              f"مرفوض/معارضة/حساب مغلق ({owed_other_amount:g} دج) ولن تدخل BALAYAGE:")
        print("  - المرفوض: أعد التشغيل بـ --revive-rejected لإرجاعها لدورية الاقتطاع")
        print("  - المعارضة/الحساب المغلق: تُحصَّل يدوياً من شاشة الدفعات")

    if upcoming:
        print("\n=== الأقساط المعلقة بعد الإصلاح — أشهر الاقتطاع القادمة ===")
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
        print("\n[بعد الحفظ]")
        print(f"  1. شاشة الأقساط الشهرية عند {fmt_ym(*anchor)} ستعرض هذه الأقساط فوراً.")
        print(f"  2. صدّر ETAT BALAYAGE لشهر {fmt_ym(*anchor)} — سيجلبها جميعاً.")
        print("  3. بعد استيراد ملف RETOUR تتحول الحالة إلى مقتطع/دفع يدوي كالعادة.")

    # ================================================================
    # الحفظ
    # ================================================================
    if not (inst_updates or flips_contract or flips_item or item_dfin):
        print("\nلا يوجد شيء لإصلاحه — كل شيء على ما يرام.")
        con.close()
        return

    if not args.dry_run:
        bak = f"{args.db}.bak-{datetime.now():%Y%m%d-%H%M%S}"
        shutil.copy2(args.db, bak)
        print(f"\nنسخة احتياطية: {bak}")

    con.execute("BEGIN")
    try:
        ts = now_ts()
        for iid, u in inst_updates.items():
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
        for iid, ndue in item_dfin.items():
            cur.execute("UPDATE contract_items SET dfin=?, updated_at=?, version=version+1 WHERE id=?",
                        (ndue, ts, iid))
        for cid, old, new in flips_contract:
            cur.execute("UPDATE contracts SET status=?, updated_at=?, version=version+1 WHERE id=?",
                        (new, ts, cid))
        for iid, old, new in flips_item:
            cur.execute("UPDATE contract_items SET status=?, updated_at=?, version=version+1 WHERE id=?",
                        (new, ts, iid))

        if args.dry_run:
            con.execute("ROLLBACK")
            print("\n[تجربة] تم التراجع عن كل شيء، لم يُحفظ أي تغيير.")
        else:
            fk = cur.execute("PRAGMA foreign_key_check").fetchall()
            if fk:
                con.execute("ROLLBACK")
                sys.exit(f"خطأ سلامة مراجع ({len(fk)} سجل) — تم التراجع عن كل شيء.")
            cur.execute(
                """INSERT INTO audit_log (store_id, user_id, action, entity_type, entity_id, details, created_at)
                   VALUES (?, NULL, ?, ?, NULL, ?, ?)""",
                (store_id, "data.fix_pending", "migration",
                 json.dumps({"anchor": fmt_ym(*anchor),
                             "moved_installments": n_moved,
                             "moved_contracts": len(moved_contracts),
                             "status_flips": len(flips_contract),
                             "item_status_flips": len(flips_item),
                             "revived_rejected": sum(1 for r in csv_rows if r[0] == "إحياء مرفوض")},
                            ensure_ascii=False), ts))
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

    # ---------------------------------------------------------------- تقرير CSV
    with open(args.report, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["نوع العملية", "المعرف", "المرجع", "الزبون", "CCP",
                    "المبلغ", "الحالة", "التاريخ القديم", "التاريخ الجديد", "ملاحظة"])
        w.writerows(csv_rows)
        for cid, old, new in flips_contract:
            w.writerow(["تغيير حالة العقد", cid, (contracts.get(cid) or {}).get("ref") or "",
                        "", "", "", f"{old} -> {new}", "", "", "مزامنة حالة العقد مع أقساطه"])
        for iid, old, new in flips_item:
            w.writerow(["تغيير حالة البند", iid, "", "", "", "",
                        f"{old} -> {new}", "", "", "مزامنة حالة بند العقد"])
    print(f"تقرير التغييرات: {args.report}")


if __name__ == "__main__":
    main()
