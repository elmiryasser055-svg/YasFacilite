// scripts/seed-electron.js
// Wrapper لتشغيل سكريبتات TypeScript تحت Electron في وضع Node.
//
// يحل مشكلة NODE_MODULE_VERSION mismatch مع better-sqlite3:
//   - better-sqlite3 مُجمَّع لـ Electron (NODE_MODULE_VERSION 128)
//   - تشغيل tsx تحت Node العادي يطلب NODE_MODULE_VERSION 115
//   - الحل: ELECTRON_RUN_AS_NODE=1 يجعل Electron يعمل كـ Node لكن
//     مع نفس NODE_MODULE_VERSION 128 — لا حاجة لإعادة بناء.
//
// محمول: Windows / macOS / Linux (يكتشف مسار electron تلقائيًا).
//
// الاستخدام (في package.json):
//   "db:seed":        "node scripts/seed-electron.js"
//   "db:seed:retour": "node scripts/seed-electron.js seed-retour.ts"
//
// أو مباشرة:
//   node scripts/seed-electron.js                # → scripts/seed.ts (الافتراضي)
//   node scripts/seed-electron.js seed-retour.ts # → scripts/seed-retour.ts
//
// المعامل الأول (اختياري): اسم ملف السكريبت داخل مجلد scripts/.
// إن لم يُمرَّر، يُستعمل seed.ts.
//
// متغيرات بيئة اختيارية (لـ seed.ts):
//   SEED_RESET=1     — افرغ كل الجداول وأعد التهيئة قسرًا.
//   DB_PATH=...      — مسار ملف SQLite (افتراضي userData/yasfacilite.sqlite).
//   SEED_TODAY=...   — تاريخ مرجعي للـ Seed (yyyy-MM-dd).
//
// متغيرات بيئة اختيارية (لـ seed-retour.ts):
//   RETOUR_PATH=...  — مسار ملف RETOUR الناتج (افتراضي ./retour-demo.txt).
//   RETOUR_RATIO=... — نسبة الأقساط PENDING للمعالجة (افتراضي 0.7).
//
// ملاحظة: يجب أن يكون package "electron" مثبتًا في node_modules.

const { spawnSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

const projectRoot = path.resolve(__dirname, "..");

// --------------------------------------------------------
// 0. حدّد اسم السكريبت من المعامل الأول (افتراضي seed.ts)
// --------------------------------------------------------
const scriptName = process.argv[2] || "seed.ts";
const seedPath = path.join(projectRoot, "scripts", scriptName);

// --------------------------------------------------------
// 1. ضبط UTF-8 على Windows (PowerShell/cmd يستعمل CP1252 افتراضيًا)
// --------------------------------------------------------
// Node يكتب UTF-8، لكن terminal على Windows قد يعرضه بـ CP1252 → نص عربي
// مشوّه. نضبط codepage إلى 65001 (UTF-8) ونمرر تواريخ UTF-8 للعملية الفرعية.
const isWindows = process.platform === "win32";
if (isWindows) {
  // chcp 65001 يضبط codepage للـ console الحالي (يؤثر على الجلسة).
  // نتجاهل الخطأ لو فشل (بعض البيئات المقيدة لا تسمح بـ chcp).
  try {
    spawnSync("chcp", ["65001"], { stdio: "ignore", shell: true });
  } catch {
    // تجاهل — الـ env التالي يكفي في أغلب الحالات.
  }
}

// --------------------------------------------------------
// 2. تحقق من وجود seed.ts
// --------------------------------------------------------
if (!fs.existsSync(seedPath)) {
  console.error(`[seed-electron] ✗ لم يتم العثور على ${seedPath}`);
  console.error(
    `[seed-electron] تأكد أن seed.ts موضوع في مجلد scripts/ في جذر المشروع.`
  );
  process.exit(1);
}

// اكتشف مسار electron binary. require("electron") يُرجع المسار الكامل للـ binary.
let electronPath;
try {
  electronPath = require("electron");
} catch {
  console.error("[seed-electron] ✗ package 'electron' غير مثبت.");
  console.error(
    "[seed-electron] ثبّته عبر: npm install --save-dev electron"
  );
  process.exit(1);
}

// اكتشف مسار tsx loader (CJS).
// tsx يوفر loader CJS في: node_modules/tsx/dist/cjs/index.cjs
// أو في الإصدارات الأقدم: node_modules/tsx/dist/loader.mjs
const tsxCandidates = [
  path.join(projectRoot, "node_modules", "tsx", "dist", "cjs", "index.cjs"),
  path.join(projectRoot, "node_modules", "tsx", "dist", "loader.mjs"),
  path.join(projectRoot, "node_modules", "tsx", "dist", "loader.cjs"),
];

let tsxLoader = null;
for (const candidate of tsxCandidates) {
  if (fs.existsSync(candidate)) {
    tsxLoader = candidate;
    break;
  }
}

if (!tsxLoader) {
  console.error("[seed-electron] ✗ لم يتم العثور على tsx loader.");
  console.error("[seed-electron] ثبّته عبر: npm install --save-dev tsx");
  console.error("[seed-electron] المسارات المتحقق منها:");
  tsxCandidates.forEach((c) => console.error(`  - ${c}`));
  process.exit(1);
}

// شغّل electron في وضع Node مع tsx loader مسجّل عبر NODE_OPTIONS.
// NODE_OPTIONS=--require <loader> يُحمّل tsx قبل تنفيذ seed.ts،
// فيسمح لـ electron بتفسير الـ TypeScript مباشرة.
//
// ضبط UTF-8 بشكل صريح للعملية الفرعية (خصوصًا على Windows):
//   - LANG/LC_ALL: ضمان locale UTF-8 (يؤثر على fmt/طباعة التواريخ في بعض
//     المكتبات، لكنه آمن أيضًا لـ Node).
//   - POWERSHELL_TELEMETRY_OPTOUT و OUTPUT_ENCODING: تعطيل telemetry فقط
//     (ليس له علاقة بالـ UTF-8 — يبقى كما هو).
//   - لا حاجة لضبط PYTHONIOENCODING — لا علاقة لـ Python هنا.
const env = {
  ...process.env,
  ELECTRON_RUN_AS_NODE: "1",
  // ضمان UTF-8 على Windows و Unix معًا (آمن — لا يؤذي القيم الحالية).
  LANG: "C.UTF-8",
  LC_ALL: "C.UTF-8",
  NODE_OPTIONS: [
    process.env.NODE_OPTIONS || "",
    `--require ${JSON.stringify(tsxLoader)}`,
  ]
    .filter(Boolean)
    .join(" "),
};

// في وضع ELECTRON_RUN_AS_NODE=1، electron يعمل كـ Node.js عادي — لا يُحمّل
// Chromium ولا يقبل خيارات Chromium مثل --no-sandbox. لا حاجة لأي خيار
// إضافي؛ الـ loader المسجّل عبر NODE_OPTIONS=--require يكفي.
const args = [
  seedPath,
];

console.log(`[seed-electron] electron: ${electronPath}`);
console.log(`[seed-electron] tsx loader: ${tsxLoader}`);
console.log(`[seed-electron] script: ${seedPath}`);
console.log(`[seed-electron] ELECTRON_RUN_AS_NODE=1`);
console.log("");

const result = spawnSync(electronPath, args, {
  stdio: "inherit",
  env,
  cwd: projectRoot,
  shell: false,
});

if (result.error) {
  console.error("[seed-electron] ✗ فشل تشغيل electron:");
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status || 0);