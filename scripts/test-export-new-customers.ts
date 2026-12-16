// scripts/test-export-new-customers.ts
// اختبار فعلي لتصدير ETAT BALAYAGE للزبائن الجدد (debits.service →
// collectNewCustomersBalayageRows + exportNewCustomersFile +
// excelExport.exportBalayage) على SQLite حقيقية.
//
// المواصفة (بطلب المستخدم):
//   الأعمدة = نفس أعمدة ملف ETAT BALAYAGE السابق (14 عمودًا) لكن
//   البيانات = الزبائن الذين **بدأوا عقودهم** في الشهر المحدد
//   (ddebut داخل الشهر/السنة المرسلين من الواجهة).
//
// التشغيل:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs --require scripts/electron-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 npx tsx scripts/test-export-new-customers.ts
//
// السيناريوهات:
//   1) فلترة الشهر: بنود ddebut في الشهر الحالي فقط — بند الشهر السابق مستبعد
//      ويظهر عند تصدير الشهر السابق
//   2) تنسيقا ddebut كلاهما يُلتقطان (YYYY-MM-DD سادة + ISO مع T)
//   3) صف لكل بند: زبون له بندان بدآ في نفس الشهر = سطران
//   4) الاستبعادات: زبون/عقد/بند محذوف ناعمًا + بند ملغى (cancelled) +
//      عقد ملغى + زبون محل آخر
//   5) قيم الصف: CompteA/CLE/NOM/PRENOM/MontantVo/DDebut/DFin/
//      NbrEcheance/JourPrel/Reference — مرجع البند نفسه
//   6) توجيه CompteB: بند بفئة → حساب الفئة، بند بلا فئة → حساب المحل
//   7) فلتر الفئة يقصّ القائمة + فئة غير موجودة → فارغة
//   8) الترتيب: اللقب ثم الاسم ثم المرجع
//   9) شهر بلا بدايات → [] و exportNewCustomersFile يرمي BusinessRuleError
//  10) exportNewCustomersFile ببيانات → حوار الحفظ الملغى (stub) يرمي
//      «تم إلغاء التصدير.» — إثبات وصول الطلب حتى الحوار
//  11) ملف xlsx: ورقة Feuil1 + الترويسة الرباعية عشر + صف البيانات الأول

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// البيئة قبل أي استدعاء لـ initDatabase
const TMP = "/tmp/yasf-export-new-customers-test";
process.env.DB_PATH = path.join(TMP, "app.sqlite");
process.env.NODE_ENV = "test";

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP, "migrations", "meta"), { recursive: true });
fs.writeFileSync(
  path.join(TMP, "migrations", "meta", "_journal.json"),
  JSON.stringify({ version: "7", dialect: "sqlite", entries: [] })
);

import { initDatabase } from "../backend/lib/db";
import { loadEnv } from "../backend/lib/env";
import {
  collectNewCustomersBalayageRows,
  exportNewCustomersFile,
} from "../backend/modules/debits/debits.service";
import { exportBalayage } from "../backend/lib/excelExport";
import {
  stores,
  categories,
  customers,
  contracts,
  contractItems,
} from "../db/schema";
