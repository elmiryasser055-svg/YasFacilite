// scripts/electron-stub.cjs
// غلاف اختبار فقط: بعض خدمات الباك-إند (debits.service) تستورد electron
// (app/dialog لحوار الحفظ). تحت node عادي حزمة electron بلا ثنائي مثبّت
// ترمي "Electron failed to install correctly" عند الاستيراد.
//
// showSaveDialog يُرجع { canceled: true } — يسمح للاختبار بالمرور عبر
// exportNewCustomersFile كاملًا حتى نقطة إلغاء الحوار (مسار BusinessRuleError
// «تم إلغاء التصدير.») دون فتح نافذة حقيقية.
//
// الاستخدام:
//   NODE_OPTIONS="--require scripts/bcrypt-stub.cjs --require scripts/electron-stub.cjs" \
//   BETTER_SQLITE3_DIR=/tmp/bsql3 \
//   npx tsx scripts/test-export-new-customers.ts
const Module = require("module");

const electronStub = {
  app: { getPath: () => "/tmp", isReady: () => true, name: "YasFacilite" },
  dialog: {
    showSaveDialog: async () => ({ canceled: true, filePath: undefined }),
  },
  ipcMain: { handle: () => {}, on: () => {} },
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "electron") return electronStub;
  return origLoad.apply(this, arguments);
};
