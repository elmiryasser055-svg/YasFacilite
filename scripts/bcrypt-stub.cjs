// scripts/bcrypt-stub.cjs
// غلاف اختبار فقط: روابط الوحدات الأصلية في node_modules مبنية لـ Electron ABI
// (عبر electron-rebuild)، وتشغيل اختبارات التقارير تحت node عادي (tsx) يفشل
// عند تحميلها. اختبارات التقارير لا تستدعي bcrypt إطلاقًا — يكفي stub شكلي،
// وbetter-sqlite3 يُوجَّه إلى نسخة node-ABI عند توفرها عبر:
//   BETTER_SQLITE3_DIR=/tmp/bsql3  (مجلد فيه node_modules/better-sqlite3 مبنية لـ node)
//
// الاستخدام:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 \
//   npx tsx scripts/test-delinquent.ts
const Module = require("module");
const path = require("path");

const stub = {
  hashSync: () => "$2a$10$stub",
  compareSync: () => false,
  hash: async () => "$2a$10$stub",
  compare: async () => false,
  genSaltSync: () => "10",
  genSalt: async () => "10",
};

const bsqlDir = process.env.BETTER_SQLITE3_DIR
  ? path.join(process.env.BETTER_SQLITE3_DIR, "node_modules", "better-sqlite3")
  : null;

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "bcrypt") return stub;
  if (request === "better-sqlite3" && bsqlDir) return origLoad.call(this, bsqlDir, parent, isMain);
  return origLoad.apply(this, arguments);
};
