// backend/modules/reports/reports.ipc.ts
import { ipcMain } from "electron";
import { withErrorHandling } from "../../middleware/ipcErrorHandler";
import * as service from "./reports.service";

export function registerReportsIpcHandlers() {
  ipcMain.handle("reports:getProfitReport", (_e, input) =>
    withErrorHandling("reports:getProfitReport", service.getProfitReportController)(input)
  );
  ipcMain.handle("reports:getMonthlySummary", (_e, input) =>
    withErrorHandling("reports:getMonthlySummary", service.getMonthlySummaryController)(input)
  );
}

