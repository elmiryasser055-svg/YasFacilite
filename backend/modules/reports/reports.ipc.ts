
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as service from "./reports.service";

export function registerReportsIpcHandlers() {
  // تقرير الأرباح السنوي — reports.profitView
  ipcMain.handle("reports:getProfitReport", (_e, input) =>
    withErrorHandling("reports:getProfitReport", service.getProfitReportController)(input)
  );

  // ملخص التحصيل الشهري (موسّع) — متاح لكل الأدوار
  ipcMain.handle("reports:getMonthlySummary", (_e, input) =>
    withErrorHandling("reports:getMonthlySummary", service.getMonthlySummaryController)(input)
  );

  // اتجاه 12 شهرًا — متاح لكل الأدوار
  ipcMain.handle("reports:getYearTrend", (_e, input) =>
    withErrorHandling("reports:getYearTrend", service.getYearTrendController)(input)
  );

  // المتأخرات وأعمارها — بلا مدخلات
  ipcMain.handle("reports:getOutstanding", (_e, input) =>
    withErrorHandling("reports:getOutstanding", service.getOutstandingController)(input ?? {})
  );

  // زبائن الخطر — متاح لكل الأدوار
  ipcMain.handle("reports:getRiskCustomers", (_e, input) =>
    withErrorHandling("reports:getRiskCustomers", service.getRiskCustomersController)(input)
  );

  // الزبائن المتوقفون عن الدفع — بحث بالاسم/CCP + فلترة بالحالة والفترة
  ipcMain.handle("reports:getDelinquentCustomers", (_e, input) =>
    withErrorHandling(
      "reports:getDelinquentCustomers",
      service.getDelinquentCustomersController
    )(input)
  );

  // الأجهزة الأكثر مبيعًا — التكلفة تُقصّ في الباكند لمن لا يملك costView
  ipcMain.handle("reports:getTopProducts", (_e, input) =>
    withErrorHandling("reports:getTopProducts", service.getTopProductsController)(input)
  );

  // الزبائن الأكثر شراءً — متاح لكل الأدوار
  ipcMain.handle("reports:getTopCustomers", (_e, input) =>
    withErrorHandling("reports:getTopCustomers", service.getTopCustomersController)(input)
  );
}