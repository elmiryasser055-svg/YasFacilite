import { contextBridge, ipcRenderer } from "electron";

// قائمة القنوات المسموح بها (whitelist). يجب أن تطابق IPC_CHANNELS في
// frontend/src/types/ipc.ts. التحقق من القناة قبل تمريرها يحمي من
// استدعاء قنوات غير مُسجّلة.
const ALLOWED_CHANNELS: string[] = [
  // auth
  "auth:isInitialized",
  "auth:setupInitial",
  "auth:login",
  // «تذكرني» — مدى الحياة: استرجاع الجلسة عند الإقلاع (auth:resume)
  // + قراءة الحالة وتفعيلها/إلغاؤها من تبويب الحساب في الإعدادات
  "auth:resume",
  "auth:getRememberMe",
  "auth:setRememberMe",
  "auth:logout",
  "auth:refreshPermissions",
  // auth — الحساب: بيانات الجلسة + تعديل اسم المستخدم/الاسم الكامل
  // + تغيير كلمة المرور (تبويب «المتجر والحساب»)
  "auth:session",
  "auth:updateProfile",
  "auth:changePassword",
  // customers
  "customers:create",
  "customers:update",
  "customers:delete",
  "customers:search",
  "customers:get",
  // products
  "products:create",
  "products:update",
  "products:delete",
  "products:search",
  "products:get",
  // contracts
  "contracts:createItem",
  "contracts:getByCustomer",
  "contracts:get",
  "contractItems:getByContract",
  "contractItems:delete",
  // حذف عقد كامل (بنوده وأقساطه معه) — زر «حذف العقد» في صفحة العقود
  "contracts:delete",
  // دفعات (أقساط) عقد — قسم «دفعات العقد» في صفحة العقود
  "contracts:getInstallments",
  // توقيف اقتطاع عقد — رسالة توقيف الاقتطاع في صفحة الطباعة
  "contracts:stopDeduction",
  // debits
  "debits:getMonthly",
  "debits:exportBalayage",
  "debits:importRetour",
  "debits:updateStatus",
  "debits:splitInstallment",
  "debits:unsplitInstallment",
  // dialogs
  "dialog:openRetourFile",
  // payments
  "payments:create",
  "payments:getByCustomer",
  // نظرة عقود الزبون — العقود والبنود مع المتبقي وأسطر أشهر الدفع
  "payments:getCustomerContracts",
  // reports
  "reports:getProfitReport",
  "reports:getMonthlySummary",
  "reports:getYearTrend",
  // reports — مجموعة التحصيل والمتأخرات
  // (getCollectionStats / getCollectionTrend حُذفتا: قناتان ميتتان لم
  // تستدعِهما الواجهة يومًا ووظيفتهما مكررة مع getMonthlySummary /
  // getYearTrend — انظر تنظيف collection.service.ts)
  "reports:getOutstanding",
  "reports:getReceivablesByCustomer",
  "reports:getRiskCustomers",
  // reports — الزبائن المتوقفون عن الدفع (عقودهم / دفعاتهم / متبقيهم)
  "reports:getDelinquentCustomers",
  // reports — الأكثر مبيعًا / الزبائن الأكثر شراءً (تبويب الأرباح)
  "reports:getTopProducts",
  "reports:getTopCustomers",
  // backup
  "backup:create",
  "backups:list",
  "backup:restore",
  // sync — مزامنة البيانات بين جهازي المحل عبر ملف ‎.yasx (المرحلة 1):
  // الحالة + الفحص قبل الاستيراد + التصدير + الاستيراد/الدمج
  "sync:getStatus",
  "sync:exportFile",
  "sync:inspectFile",
  "sync:importFile",
  // licensing
  "license:status",
  "license:activate",
  // settings
  "settings:get",
  "settings:getAll",
  "settings:set",
  // categories — فئات الاقتطاع (فئة 10 / فئة 30)
  "categories:list",
  "categories:create",
  "categories:update",
  "categories:delete",
  // print
  "print:getPrelevementData",
  // system
  "system:getMode",
  "system:getLanguage",
  "system:setLanguage",
  "system:getTheme",
  "system:setTheme",
];

contextBridge.exposeInMainWorld("yasfacile", {
  invoke: async (channel: string, ...args: unknown[]): Promise<unknown> => {
    if (!ALLOWED_CHANNELS.includes(channel)) {
      throw new Error(`IPC channel not allowed: ${channel}`);
    }
    return ipcRenderer.invoke(channel, ...args);
  },
});